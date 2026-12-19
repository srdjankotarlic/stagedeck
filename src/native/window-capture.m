#import <Foundation/Foundation.h>
#import <AppKit/AppKit.h>
#import <ScreenCaptureKit/ScreenCaptureKit.h>
#import <CoreMedia/CoreMedia.h>
#import <CoreImage/CoreImage.h>
#import <ImageIO/ImageIO.h>
#import <VideoToolbox/VideoToolbox.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
static NSMutableArray *streams;
static void sendJSON(NSDictionary *object){NSData *data=[NSJSONSerialization dataWithJSONObject:object options:0 error:NULL];if(!data)return;@synchronized(streams){fwrite(data.bytes,1,data.length,stdout);fputc('\n',stdout);fflush(stdout);}}
@interface FrameSink:NSObject<SCStreamOutput,SCStreamDelegate>
@property NSString *role;
@property CIContext *context;
@property CGColorSpaceRef colorSpace;
@property NSUInteger frames;
@property VTCompressionSessionRef encoder;
@property BOOL software;
@property CGRect crop;
@property CVPixelBufferPoolRef pool;
@property NSData *last;
@end
@implementation FrameSink
// Only the slide, without the window around it. Copies the two picture planes.
-(CVPixelBufferRef)copyCropped:(CVPixelBufferRef)pixel{
 if(CGRectIsEmpty(self.crop))return CVPixelBufferRetain(pixel);
 size_t x=(size_t)self.crop.origin.x,y=(size_t)self.crop.origin.y,w=(size_t)self.crop.size.width,h=(size_t)self.crop.size.height;
 if(x+w>CVPixelBufferGetWidth(pixel)||y+h>CVPixelBufferGetHeight(pixel)||CVPixelBufferGetPlaneCount(pixel)!=2)return CVPixelBufferRetain(pixel);
 if(!self.pool){CVPixelBufferPoolRef made=NULL;CVPixelBufferPoolCreate(NULL,NULL,(__bridge CFDictionaryRef)@{(__bridge NSString *)kCVPixelBufferPixelFormatTypeKey:@(CVPixelBufferGetPixelFormatType(pixel)),(__bridge NSString *)kCVPixelBufferWidthKey:@(w),(__bridge NSString *)kCVPixelBufferHeightKey:@(h),(__bridge NSString *)kCVPixelBufferIOSurfacePropertiesKey:@{}},&made);self.pool=made;}
 CVPixelBufferRef result=NULL;if(!self.pool||CVPixelBufferPoolCreatePixelBuffer(NULL,self.pool,&result)!=kCVReturnSuccess)return CVPixelBufferRetain(pixel);
 CVPixelBufferLockBaseAddress(pixel,kCVPixelBufferLock_ReadOnly);CVPixelBufferLockBaseAddress(result,0);
 for(size_t plane=0;plane<2;plane++){
  const uint8_t *from=CVPixelBufferGetBaseAddressOfPlane(pixel,plane);uint8_t *to=CVPixelBufferGetBaseAddressOfPlane(result,plane);
  size_t fromRow=CVPixelBufferGetBytesPerRowOfPlane(pixel,plane),toRow=CVPixelBufferGetBytesPerRowOfPlane(result,plane),rows=plane?h/2:h,top=plane?y/2:y;
  for(size_t row=0;row<rows;row++)memcpy(to+row*toRow,from+(top+row)*fromRow+x,w);
 }
 CVPixelBufferUnlockBaseAddress(result,0);CVPixelBufferUnlockBaseAddress(pixel,kCVPixelBufferLock_ReadOnly);
 CVBufferPropagateAttachments(pixel,result);return result;
}
-(void)send:(NSData *)jpeg width:(size_t)width height:(size_t)height{
 // The same picture again would only take the place of the next one.
 if([self.last isEqualToData:jpeg])return;self.last=jpeg;
 sendJSON(@{@"role":self.role,@"width":@(width),@"height":@(height),@"sequence":@(++self.frames),@"jpeg":[jpeg base64EncodedStringWithOptions:0]});
}
// The Mac's media hardware makes the pictures, so 60 a second keep the processor free.
-(BOOL)encode:(CVImageBufferRef)pixel time:(CMTime)time{
 if(self.software)return NO;
 size_t width=CVPixelBufferGetWidth(pixel),height=CVPixelBufferGetHeight(pixel);
 if(!self.encoder){
  VTCompressionSessionRef made=NULL;NSDictionary *hardware=@{(__bridge NSString *)kVTVideoEncoderSpecification_RequireHardwareAcceleratedVideoEncoder:@YES};
  if(VTCompressionSessionCreate(NULL,(int32_t)width,(int32_t)height,kCMVideoCodecType_JPEG,(__bridge CFDictionaryRef)hardware,NULL,NULL,NULL,NULL,&made)!=noErr||!made){self.software=YES;return NO;}
  VTSessionSetProperty(made,kVTCompressionPropertyKey_RealTime,kCFBooleanTrue);VTSessionSetProperty(made,kVTCompressionPropertyKey_Quality,(__bridge CFNumberRef)@0.92);self.encoder=made;
 }
 OSStatus status=VTCompressionSessionEncodeFrameWithOutputHandler(self.encoder,pixel,time,kCMTimeInvalid,NULL,NULL,^(OSStatus result,VTEncodeInfoFlags flags,CMSampleBufferRef sample){
  if(result!=noErr||!sample)return;CMBlockBufferRef block=CMSampleBufferGetDataBuffer(sample);if(!block)return;
  @autoreleasepool{size_t length=CMBlockBufferGetDataLength(block);NSMutableData *jpeg=[NSMutableData dataWithLength:length];
   if(CMBlockBufferCopyDataBytes(block,0,length,jpeg.mutableBytes)==kCMBlockBufferNoErr)[self send:jpeg width:width height:height];}
 });
 if(status==noErr)return YES;
 VTCompressionSessionInvalidate(self.encoder);CFRelease(self.encoder);self.encoder=NULL;self.software=YES;return NO;
}
-(void)stream:(SCStream *)stream didStopWithError:(NSError *)error{sendJSON(@{@"error":error.localizedDescription?:@"PowerPoint capture stopped"});}
-(void)stream:(SCStream *)stream didOutputSampleBuffer:(CMSampleBufferRef)sample ofType:(SCStreamOutputType)type{
 if(type!=SCStreamOutputTypeScreen||!CMSampleBufferIsValid(sample))return;
 CVImageBufferRef full=CMSampleBufferGetImageBuffer(sample);if(!full)return;
 CVPixelBufferRef pixel=[self copyCropped:full];
 if([self encode:pixel time:CMSampleBufferGetPresentationTimeStamp(sample)]){CVPixelBufferRelease(pixel);return;}
 @autoreleasepool{
  CIImage *image=[CIImage imageWithCVPixelBuffer:pixel];CGImageRef cg=[self.context createCGImage:image fromRect:image.extent format:kCIFormatBGRA8 colorSpace:self.colorSpace];CVPixelBufferRelease(pixel);if(!cg)return;
  NSMutableData *jpeg=[NSMutableData data];CGImageDestinationRef destination=CGImageDestinationCreateWithData((__bridge CFMutableDataRef)jpeg,(__bridge CFStringRef)UTTypeJPEG.identifier,1,NULL);
  if(destination){CGImageDestinationAddImage(destination,cg,(__bridge CFDictionaryRef)@{(__bridge NSString *)kCGImageDestinationLossyCompressionQuality:@0.9});CGImageDestinationFinalize(destination);CFRelease(destination);
   [self send:jpeg width:CGImageGetWidth(cg) height:CGImageGetHeight(cg)];}
  CGImageRelease(cg);
 }
}
@end
int main(int argc,const char *argv[]){@autoreleasepool{
 [NSApplication sharedApplication];[NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
 if(argc<3)return 1;NSString *name=[@(argv[1]) precomposedStringWithCanonicalMapping].lowercaseString;NSArray *roles=[@(argv[2]) componentsSeparatedByString:@","];
 streams=[NSMutableArray array];NSMutableArray *sinks=[NSMutableArray array];
 [SCShareableContent getShareableContentExcludingDesktopWindows:YES onScreenWindowsOnly:NO completionHandler:^(SCShareableContent *content,NSError *error){
  if(error){sendJSON(@{@"error":error.localizedDescription});exit(2);}
  for(NSString *role in roles){SCWindow *source=nil;
   for(SCWindow *window in content.windows){if(![window.owningApplication.bundleIdentifier.lowercaseString isEqualToString:@"com.microsoft.powerpoint"])continue;
    NSString *title=[[window.title precomposedStringWithCanonicalMapping].lowercaseString stringByReplacingOccurrencesOfString:@" [compatibility mode]" withString:@""];
    // With the file's extension when Finder shows extensions.
    if(![title containsString:[NSString stringWithFormat:@"[%@]",name]]&&![title containsString:[NSString stringWithFormat:@"[%@.",name]])continue;
    // A show in a window has one such window; its other words depend on PowerPoint's language.
    if(argc>4&&[role isEqualToString:@"slides"]&&![title hasPrefix:name]){source=window;break;}
    if(([role isEqualToString:@"notes"]&&[title containsString:@"presenter view"])||([role isEqualToString:@"slides"]&&[title containsString:@"slide show"])){source=window;break;}}
   if(!source){sendJSON(@{@"error":[NSString stringWithFormat:@"PowerPoint %@ window not found",role]});exit(3);}
   SCContentFilter *filter=[[SCContentFilter alloc] initWithDesktopIndependentWindow:source];
   SCStreamConfiguration *config=[[SCStreamConfiguration alloc] init];CGFloat width=source.frame.size.width,height=source.frame.size.height;CGFloat scale=MIN(1.0,1920.0/MAX(width,1));CGRect slide=CGRectZero;
   // A show in a window: the slide sits in the middle, under the title bar.
   double ratio=argc>4?atof(argv[4]):0,title=argc>5?atof(argv[5]):0;
   if(ratio>0&&[role isEqualToString:@"slides"]){
    CGFloat room=height-title,tall=MIN(room,width/ratio),wide=tall*ratio;scale=MIN(1920.0/wide,1080.0/tall);
    // macOS never enlarges a window's picture, so no more than the window's own pixels.
    CGFloat own=1;if(@available(macOS 14.0,*))own=MAX(1,filter.pointPixelScale);scale=MIN(scale,own);
    #define EVEN(v) ((CGFloat)(((long)round(v))&~1L))
    // Two pixels inside, where PowerPoint's soft edge has ended.
    CGFloat x=EVEN((width-wide)/2*scale+2.5),y=EVEN((title+(room-tall)/2)*scale+2.5);
    slide=CGRectMake(x,y,EVEN(((width+wide)/2*scale-x)-2.5),EVEN(((title+(room+tall)/2)*scale-y)-2.5));
   }
   config.width=((size_t)round(width*scale)+1)&~(size_t)1;config.height=((size_t)round(height*scale)+1)&~(size_t)1;config.minimumFrameInterval=kCMTimeZero; // every picture the window makes; any limit, even 1/120, drops some of them
   config.queueDepth=8;
   // Outputs read the picture as sRGB, so it is captured in sRGB and not in the monitor's own profile.
   config.colorSpaceName=kCGColorSpaceSRGB;config.showsCursor=NO;config.pixelFormat=kCVPixelFormatType_420YpCbCr8BiPlanarFullRange;config.colorMatrix=kCVImageBufferYCbCrMatrix_ITU_R_601_4; // what JPEG expects
   if(@available(macOS 14.0,*)){config.ignoreShadowsSingleWindow=YES;config.shouldBeOpaque=YES;}
   FrameSink *sink=[[FrameSink alloc] init];sink.role=role;sink.crop=slide;sink.colorSpace=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);sink.context=[CIContext contextWithOptions:@{kCIContextUseSoftwareRenderer:@NO}];[sinks addObject:sink];
   SCStream *stream=[[SCStream alloc] initWithFilter:filter configuration:config delegate:sink];[streams addObject:stream];
   NSError *addError=nil;if(![stream addStreamOutput:sink type:SCStreamOutputTypeScreen sampleHandlerQueue:dispatch_queue_create("com.stagedeck.capture-frames",DISPATCH_QUEUE_SERIAL) error:&addError]){sendJSON(@{@"error":addError.localizedDescription});exit(4);}
   sendJSON(@{@"source":role,@"title":source.title?:@"",@"windowId":@(source.windowID)});
   [stream startCaptureWithCompletionHandler:^(NSError *startError){if(startError){sendJSON(@{@"error":startError.localizedDescription});exit(5);}}];
  }
 }];
 [[NSRunLoop currentRunLoop] run];(void)sinks;
}return 0;}
