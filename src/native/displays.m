#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>
static NSArray *capture(void) {
  uint32_t count=0; CGGetOnlineDisplayList(0,NULL,&count);
  CGDirectDisplayID *ids=calloc(count,sizeof(CGDirectDisplayID));
  CGGetOnlineDisplayList(count,ids,&count); NSMutableArray *frames=[NSMutableArray array];
  for(uint32_t i=0;i<count;i++){
    CGRect b=CGDisplayBounds(ids[i]);CGDisplayModeRef mode=CGDisplayCopyDisplayMode(ids[i]);
    [frames addObject:@{@"id":@(ids[i]),@"x":@((int)b.origin.x),@"y":@((int)b.origin.y),@"width":@((int)b.size.width),@"height":@((int)b.size.height),@"mirror":@(CGDisplayMirrorsDisplay(ids[i])),@"mode":@(mode?CGDisplayModeGetIODisplayModeID(mode):0),@"main":@(CGDisplayIsMain(ids[i])),@"internal":@(CGDisplayIsBuiltin(ids[i]))}];if(mode)CGDisplayModeRelease(mode);
  }
  free(ids);return frames;
}
static BOOL online(CGDirectDisplayID id){return CGDisplayIsOnline(id);}
static BOOL apply(NSArray *frames,BOOL restore) {
  CGDisplayConfigRef config=NULL;
  if(CGBeginDisplayConfiguration(&config)!=kCGErrorSuccess)return NO;
  // Reset cloning before rebuilding groups. Origins and modes are restored atomically.
  for(NSDictionary *f in frames){CGDirectDisplayID id=[f[@"id"] unsignedIntValue];if(!online(id))continue;
    if(CGConfigureDisplayMirrorOfDisplay(config,id,kCGNullDirectDisplay)!=kCGErrorSuccess){CGCancelDisplayConfiguration(config);return NO;}}
  for(NSDictionary *f in frames){CGDirectDisplayID id=[f[@"id"] unsignedIntValue];if(!online(id))continue;
    if(restore&&f[@"mode"]){CFArrayRef modes=CGDisplayCopyAllDisplayModes(id,NULL);if(modes){for(CFIndex j=0;j<CFArrayGetCount(modes);j++){CGDisplayModeRef mode=(CGDisplayModeRef)CFArrayGetValueAtIndex(modes,j);if(CGDisplayModeGetIODisplayModeID(mode)==[f[@"mode"] unsignedIntValue]){CGConfigureDisplayWithDisplayMode(config,id,mode,NULL);break;}}CFRelease(modes);}}
    if(CGConfigureDisplayOrigin(config,id,[f[@"x"] intValue],[f[@"y"] intValue])!=kCGErrorSuccess){CGCancelDisplayConfiguration(config);return NO;}
  }
  for(NSDictionary *f in frames){CGDirectDisplayID id=[f[@"id"] unsignedIntValue],master=[f[@"mirror"] unsignedIntValue];if(!online(id)||!master||!online(master))continue;
    CGError mirrorError=CGConfigureDisplayMirrorOfDisplay(config,id,master);if(mirrorError!=kCGErrorSuccess){fprintf(stderr,"Mirror %u -> %u failed (%d)\n",id,master,mirrorError);CGCancelDisplayConfiguration(config);return NO;}}
  CGError completeError=CGCompleteDisplayConfiguration(config,kCGConfigureForSession);if(completeError)fprintf(stderr,"Display commit failed (%d)\n",completeError);return completeError==kCGErrorSuccess;
}
// PowerPoint's windows as the window server draws them. A window PowerPoint has
// closed keeps fading out for a moment, with its alpha going down to zero.
static NSSet *officeProcesses(void){
  NSMutableSet *owners=[NSMutableSet set];
  for(NSRunningApplication *running in [[NSWorkspace sharedWorkspace] runningApplications])
    if([running.bundleIdentifier.lowercaseString isEqualToString:@"com.microsoft.powerpoint"])[owners addObject:@(running.processIdentifier)];
  return owners;
}
static NSArray *officeWindows(NSSet *owners){
  NSMutableArray *list=[NSMutableArray array];if(!owners.count)return list;
  NSArray *windows=CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionAll|kCGWindowListExcludeDesktopElements,kCGNullWindowID));
  for(NSDictionary *w in windows){
    if(![owners containsObject:w[(__bridge NSString *)kCGWindowOwnerPID]])continue;
    NSDictionary *b=w[(__bridge NSString *)kCGWindowBounds];
    [list addObject:@{@"id":w[(__bridge NSString *)kCGWindowNumber]?:@0,@"x":b[@"X"]?:@0,@"y":b[@"Y"]?:@0,@"width":b[@"Width"]?:@0,@"height":b[@"Height"]?:@0,
      @"alpha":w[(__bridge NSString *)kCGWindowAlpha]?:@1,@"onscreen":@([w[(__bridge NSString *)kCGWindowIsOnscreen] boolValue]),@"name":w[(__bridge NSString *)kCGWindowName]?:@""}];
  }
  return list;
}
int main(int argc,const char *argv[]){@autoreleasepool{
  if(argc<3)return 1;
  NSString *operation=@(argv[1]),*file=@(argv[2]);NSFileManager *fm=[NSFileManager defaultManager];BOOL ok=YES;
  if([operation isEqualToString:@"windows"]){
    NSData *result=[NSJSONSerialization dataWithJSONObject:@{@"ok":@YES,@"windows":officeWindows(officeProcesses())} options:0 error:NULL];
    puts([[NSString alloc] initWithData:result encoding:NSUTF8StringEncoding].UTF8String);return 0;
  }
  // One line of PowerPoint windows about every 15 ms, for at most 5 seconds,
  // while StageDeck waits for a closed show to fade out.
  if([operation isEqualToString:@"watch-office"]){
    NSSet *owners=officeProcesses();
    for(int line=0;line<330;line++){@autoreleasepool{
      NSData *windows=[NSJSONSerialization dataWithJSONObject:officeWindows(owners) options:0 error:NULL];
      fwrite(windows.bytes,1,windows.length,stdout);fputc('\n',stdout);fflush(stdout);
      usleep(15000);
    }}
    return 0;
  }
  // The height of a window's title bar, which differs between macOS versions.
  if([operation isEqualToString:@"title-bar"]){
    NSRect frame=[NSWindow frameRectForContentRect:NSMakeRect(0,0,800,600) styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable];
    printf("{\"ok\":true,\"height\":%g}\n",frame.size.height-600);return 0;
  }
  // Holds monitors (file: "id,id") at a refresh rate, with the same resolution,
  // until stdin closes. The change belongs to this process only, so macOS puts
  // the user's own setting back when StageDeck quits, even after a crash.
  if([operation isEqualToString:@"hold-rate"]&&argc==4){
    double wanted=atof(argv[3]);CGDisplayConfigRef config=NULL;NSMutableArray *missing=[NSMutableArray array];BOOL changed=NO;
    if(CGBeginDisplayConfiguration(&config)!=kCGErrorSuccess)return 1;
    for(NSString *text in [file componentsSeparatedByString:@","]){
      CGDirectDisplayID display=(CGDirectDisplayID)strtoul(text.UTF8String,NULL,10);CGDisplayModeRef now=CGDisplayCopyDisplayMode(display);if(!now)continue;
      if(fabs(CGDisplayModeGetRefreshRate(now)-wanted)<0.1){CGDisplayModeRelease(now);continue;}
      NSArray *modes=CFBridgingRelease(CGDisplayCopyAllDisplayModes(display,(__bridge CFDictionaryRef)@{(__bridge NSString *)kCGDisplayShowDuplicateLowResolutionModes:@YES}));
      CGDisplayModeRef best=NULL;double distance=0.6;
      for(NSObject *item in modes){CGDisplayModeRef mode=(__bridge CGDisplayModeRef)item;
        if(CGDisplayModeGetWidth(mode)!=CGDisplayModeGetWidth(now)||CGDisplayModeGetHeight(mode)!=CGDisplayModeGetHeight(now)||CGDisplayModeGetPixelWidth(mode)!=CGDisplayModeGetPixelWidth(now)||CGDisplayModeGetPixelHeight(mode)!=CGDisplayModeGetPixelHeight(now)||!CGDisplayModeIsUsableForDesktopGUI(mode))continue;
        double d=fabs(CGDisplayModeGetRefreshRate(mode)-wanted);if(d<distance){distance=d;best=mode;}}
      if(best&&CGConfigureDisplayWithDisplayMode(config,display,best,NULL)==kCGErrorSuccess)changed=YES;else if(!best)[missing addObject:@(display)];
      CGDisplayModeRelease(now);
    }
    if(changed)ok=CGCompleteDisplayConfiguration(config,kCGConfigureForAppOnly)==kCGErrorSuccess;else CGCancelDisplayConfiguration(config);
    NSData *result=[NSJSONSerialization dataWithJSONObject:@{@"ok":@(ok),@"missing":missing} options:0 error:NULL];
    puts([[NSString alloc] initWithData:result encoding:NSUTF8StringEncoding].UTF8String);fflush(stdout);
    char buffer[16];while(read(STDIN_FILENO,buffer,sizeof buffer)>0){}
    return 0;
  }
  if([operation isEqualToString:@"restore"]){
    if([fm fileExistsAtPath:file]){NSArray *frames=[NSJSONSerialization JSONObjectWithData:[NSData dataWithContentsOfFile:file] options:0 error:NULL];ok=[frames isKindOfClass:[NSArray class]]&&apply(frames,YES);if(ok)[fm removeItemAtPath:file error:NULL];}
  }else if([operation isEqualToString:@"prepare"]&&argc==4){
    CGDirectDisplayID control=(CGDirectDisplayID)strtoul(argv[3],NULL,10);NSArray *frames=capture();NSDictionary *target=nil;
    for(NSDictionary *f in frames)if([f[@"id"] unsignedIntValue]==control)target=f;
    if(!target)ok=NO;
    else if(control!=CGMainDisplayID()){
      if(![fm fileExistsAtPath:file]){NSData *saved=[NSJSONSerialization dataWithJSONObject:frames options:0 error:NULL];ok=[saved writeToFile:file options:NSDataWritingAtomic error:NULL];}
      if(ok){NSMutableArray *shifted=[NSMutableArray array];for(NSDictionary *f in frames){NSMutableDictionary *next=[f mutableCopy];next[@"x"]=@([f[@"x"] intValue]-[target[@"x"] intValue]);next[@"y"]=@([f[@"y"] intValue]-[target[@"y"] intValue]);[shifted addObject:next];}ok=apply(shifted,NO);}
    }
  }else if(![operation isEqualToString:@"status"])ok=NO;
  if(!ok){fprintf(stderr,"Izabrani raspored monitora nije podržan ili ga sistem nije primenio.\n");return 1;}
  NSMutableArray *ids=[NSMutableArray array];for(NSScreen *s in [NSScreen screens])[ids addObject:s.deviceDescription[@"NSScreenNumber"]];
  NSData *result=[NSJSONSerialization dataWithJSONObject:@{@"ok":@YES,@"displayIds":ids,@"physical":capture()} options:0 error:NULL];puts([[NSString alloc] initWithData:result encoding:NSUTF8StringEncoding].UTF8String);
}return 0;}
