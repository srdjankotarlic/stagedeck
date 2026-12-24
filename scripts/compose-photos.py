"""Places real StageDeck screens into photographs, matching perspective, brightness, softness and grain.
usage: python3 scripts/compose-photos.py <photos> <masters> <slides> <out> [desk stage tablet monitor]
  photos   the originals listed in docs/CREDITS.md, named by their Pexels number (34623187.jpg ...)
  masters  STAGEDECK_CAPTURE_MASTERS from scripts/capture-public.cjs
  slides   PNG slides from renderSlides() in scripts/sample-show.cjs
"""
import cv2,numpy as np,sys
from multiprocessing import Pool
PHOTOS,M,SL,OUT=[a.rstrip('/')+'/' for a in sys.argv[1:5]]
rng=np.random.default_rng(4)
lin=lambda a:(a.astype(np.float32)/255)**2.2
def srgb(a):return (np.clip(a,0,1)**(1/2.2)*255+rng.uniform(-.5,.5,a.shape)).clip(0,255).astype(np.uint8)
def warp(src,quad,shape,ss=2):
    h,w=src.shape[:2];q=np.float32(quad)
    x0,y0=np.floor(q.min(0)-20).astype(int);x1,y1=np.ceil(q.max(0)+20).astype(int);x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,shape[1]),min(y1,shape[0])
    d=(q-[x0,y0])*ss
    # shrink the source first so that text does not alias
    f=max(np.linalg.norm(d[1]-d[0])/w,.01)
    if f<.7: src=cv2.resize(src,None,fx=f*1.2,fy=f*1.2,interpolation=cv2.INTER_AREA);h,w=src.shape[:2]
    H=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),np.float32(d))
    size=((x1-x0)*ss,(y1-y0)*ss)
    im=cv2.warpPerspective(src,H,size,flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);ma=cv2.warpPerspective(np.ones((h,w),np.float32),H,size)
    return cv2.resize(im,(x1-x0,y1-y0),interpolation=cv2.INTER_AREA),cv2.resize(ma,(x1-x0,y1-y0),interpolation=cv2.INTER_AREA),(x0,y0,x1,y1)
def grow(q,n):
    q=np.float32(q);c=q.mean(0);v=q-c;return q+np.sign(v)*n
def put(out,src,quad,gain=(1,1,1),lift=(0,0,0),blur=0,mask_blur=1.2,grain=.012,keep=None,vary=None,glow=0,pad=5):
    im,ma,(x0,y0,x1,y1)=warp(src,grow(quad,pad),out.shape);im=lin(im)*np.float32(gain)+np.float32(lift)
    if blur: im=cv2.GaussianBlur(im,(0,0),blur)
    if vary is not None:
        soft=cv2.GaussianBlur(im,(0,0),vary[2]);yy,xx=np.mgrid[y0:y1,x0:x1];(ax,ay),(bx,by)=vary[:2]
        t=np.clip(((xx-ax)*(bx-ax)+(yy-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2),0,1)[...,None].astype(np.float32);im=im*(1-t)+soft*t
    n=cv2.GaussianBlur(rng.normal(0,1,im.shape).astype(np.float32),(0,0),1.1);im=im+n*grain*(np.sqrt(np.clip(im,0,1))+.15)
    ma=cv2.GaussianBlur(ma,(0,0),mask_blur)
    if keep is not None: ma=ma*(1-keep[y0:y1,x0:x1])
    roi=out[y0:y1,x0:x1]
    out[y0:y1,x0:x1]=roi*(1-ma[...,None])+im*ma[...,None]
    if glow:
        full=np.zeros((out.shape[0]//8+1,out.shape[1]//8+1,3),np.float32);full[y0//8:y0//8+(y1-y0)//8,x0//8:x0//8+(x1-x0)//8]=cv2.resize(im*ma[...,None],((x1-x0)//8,(y1-y0)//8),interpolation=cv2.INTER_AREA)
        g=cv2.GaussianBlur(full,(0,0),12);out+=cv2.resize(g,(out.shape[1],out.shape[0]))*glow
rd=lambda f:cv2.imread(f)
wide=lambda n:rd(M+'wide-'+n+'.png')
def desk():
    p=rd(PHOTOS+'34623187.jpg');o=lin(p);slide=rd(SL+'03 Keynote - Maya Chen-1.png')
    for q in ([(591,1105),(1442,1136),(1446,1568),(601,1574)],[(4122,1078),(5063,1010),(5058,1531),(4125,1544)]): put(o,slide,q,gain=(1.35,1.2,1.2),lift=(.035,.015,.03),blur=2.6,mask_blur=3,glow=.12,pad=7)
    put(o,wide('live'),[(3352,1762),(4241,1778),(4241,2337),(3355,2248)],gain=(1.75,1.55,1.5),lift=(.012,.006,.005),blur=1.0,mask_blur=1.6,glow=.1)
    cv2.imwrite(OUT+'desk.png',srgb(o))
def stage():
    p=rd(PHOTOS+'29708240.jpg');o=lin(p)
    put(o,rd(SL+'03 Keynote - Maya Chen-2.png'),[(2144,1564),(4476,1056),(4660,2616),(2020,2768)],gain=(1.0,1.0,1.05),lift=(.05,.022,.03),blur=1.2,mask_blur=2,glow=.05)
    cv2.imwrite(OUT+'stage.png',srgb(o))
def tablet():
    p=rd(PHOTOS+'9783825.jpg');o=lin(p)
    f=cv2.GaussianBlur(p,(0,0),4).astype(np.float32);b,g,r=cv2.split(f);skin=((r>b*1.25)&(r>38)).astype(np.float32);zone=np.zeros(p.shape[:2],np.float32);cv2.fillPoly(zone,[np.int32([(2200,2380),(3180,2720),(3180,3300),(2100,3300)])],1)
    skin=cv2.GaussianBlur(cv2.morphologyEx(skin*zone,cv2.MORPH_CLOSE,np.ones((25,25))),(0,0),4)
    put(o,rd(M+'pro-stage-view-tablet.png'),[(3403,1672),(4882,2236),(3687,3139),(2311,2352)],gain=(1.5,1.35,1.2),lift=(.02,.008,.003),blur=1.2,mask_blur=2.5,keep=skin,vary=((3000,2050),(4500,2900),7),glow=.1)
    cv2.imwrite(OUT+'tablet.png',srgb(o))
def monitor():
    p=rd(PHOTOS+'8774464.jpg');o=lin(p)
    put(o,wide('request'),[(1312,825),(3650,91),(3671,1698),(947,2082)],pad=12,gain=(1.6,1.45,1.4),lift=(.012,.005,.004),blur=1.3,mask_blur=2,glow=.08)
    cv2.imwrite(OUT+'monitor.png',srgb(o))
if __name__=='__main__':
    names=sys.argv[5:] or ['desk','stage','tablet','monitor']
    with Pool(4) as pool: [r.get() for r in [pool.apply_async(globals()[n]) for n in names]]
