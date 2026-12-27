"""One soft range of colours for every painted page. The paintings come out of the generator very bright; here strong colours are held under a ceiling of their own hue (sharp greens and electric blues lowest), and what they lose in strength they gain in light, so they turn pastel and not grey. Hues stay, only acid green moves a little towards the sea."""
import cv2,numpy as np
#            pink red coral orange yellow lime green mint cyan sky blue violet purple (hue in degrees, Lab)
HUE =[0,  25, 45, 65, 85, 110,135,165,200,250,285,305,330,360]
TOP =[50, 54, 56, 56, 58, 44, 38, 36, 38, 44, 50, 50, 48, 50]
GAIN=[.24,.30,.26,.14,.05,.12,.20,.16,.12,.14,.16,.16,.20,.24]
KNEE,LIFT=20.,.93
def grade_lab(f):
    L,a,b=f[...,0],f[...,1],f[...,2]; C=np.hypot(a,b); h=np.degrees(np.arctan2(b,a))%360; top=np.interp(h,HUE,TOP); gain=np.interp(h,HUE,GAIN)
    D=np.where(C>KNEE,KNEE+(top-KNEE)*(1-np.exp(-(C-KNEE)/(top-KNEE))),C); L=100-(100-L)*LIFT; L=L+(C-D)*gain*np.clip((L-12)/30,0,1)*np.clip((97-L)/25,0,1); g=np.radians(h+10*np.clip(1-np.abs(h-125)/40,0,1))
    return np.dstack([L,D*np.cos(g),D*np.sin(g)]).astype(np.float32)
def grade(im): return (np.clip(cv2.cvtColor(grade_lab(cv2.cvtColor(im.astype(np.float32)/255,cv2.COLOR_BGR2LAB)),cv2.COLOR_LAB2BGR),0,1)*255+.5).astype(np.uint8)
