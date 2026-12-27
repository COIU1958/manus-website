/* CIU — the drawing of the Industries plates (see js/sets/engine.js).
   The plates are wireframes and stay wireframes. Faces are laid down first in midnight
   blue, only to hide what is behind them; everything you read is line:
     edges       from the model, heavier up close and finer with distance
     outlines    of anything round, found per pixel where the surface turns away
     isolines    across curved surfaces and people, spaced to suit their size on screen
   Lamps, sparks and molten steel don't light surfaces, they brighten the lines near them.
   Order of a frame: floor reflection, faces, edges, sparks and smoke, bloom, tone. */
(() => {
  'use strict';
  const S = window.CIU_SETS, { V, M, Geo, STRIDE, LINE } = S;
  const MAXL = 14, MAXP = 1400, NB = S.BONES || 27;

  /* ------------------------------------------------------------------ shaders */
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
`;
  const NOISE = `
uniform sampler3D uN; uniform float uT;
float vn(vec3 p){ return texture(uN,p/64.).r; }
float fb(vec3 p){ return texture(uN,p/16.).g; }
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;
  /* INK: what colour a material is drawn in, and how strongly the light finds it */
  const INK = `
#define NL ${MAXL}
uniform vec3 uEye,uTint; uniform int uNL; uniform vec4 uL0[NL],uL1[NL],uL2[NL],uL3[NL]; uniform vec4 uFog; uniform vec2 uLit;
vec3 reach(vec3 X){
  vec3 s=vec3(0.);
  for(int i=0;i<NL;i++){ if(i>=uNL) break; vec4 a=uL0[i],b=uL1[i],c=uL2[i],d=uL3[i];
    if(b.w>1.5){ s+=b.rgb*.35; continue; }
    vec3 q=a.xyz-X; float r2=dot(q,q),r=sqrt(r2); if(r>a.w) continue; float w=r/a.w; w*=w; float at=1.-w*w; at*=at/(r2+.12); if(b.w>.5) at*=smoothstep(c.w,d.x,dot(-q/r,c.xyz)); s+=b.rgb*at; }
  return s;
}
float redness(vec3 c){ float m=max(c.g,c.b); return smoothstep(.24,.1,m/max(c.r,.002))*smoothstep(.02,.09,c.r); }
vec3 ink(vec3 c,float gl){
  float v=smoothstep(.16,.86,pow(dot(c,vec3(.34,.5,.16)),.42));
  vec3 k=mix(vec3(.050,.135,.37),vec3(.36,.60,1.0),v);
  k=mix(k,vec3(1.05,.040,.090),redness(c));
  if(gl>.02){ float m=max(c.r,max(c.g,c.b)); k=mix(k,c/max(m,.01)*1.5,smoothstep(.02,.5,gl)); }
  return k;
}
vec3 litBy(vec3 k,vec3 X){
  vec3 e=reach(X)*uLit.x; float l=dot(e,vec3(.3,.5,.2)),a=1.-exp(-l*1.6); vec3 h=e/max(max(e.r,max(e.g,e.b)),1e-4);
  float warm=clamp((h.r-h.b)*1.25,0.,1.); vec3 t=mix(k,h*dot(k,vec3(.4,.4,.2))*1.7,warm*.86*a);
  return t*mix(uLit.y,1.55,a);
}
`;
  const VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM; layout(location=4) in vec3 aU;
layout(location=6) in vec4 i0; layout(location=7) in vec4 i1; layout(location=8) in vec4 i2; layout(location=9) in vec4 iT;
uniform mat4 uVP; out vec3 vW,vN,vU; out vec4 vC; flat out vec4 vM; flat out float vS;
void main(){
  vec4 q=vec4(aP,1.); vec3 a=i0.xyz,b=i1.xyz,c=i2.xyz; vW=vec3(dot(i0,q),dot(i1,q),dot(i2,q)); vN=vec3(dot(cross(b,c),aN),dot(cross(c,a),aN),dot(cross(a,b),aN));
  vU=aU; vC=vec4(pow(aC.rgb,vec3(2.2))*iT.rgb,aC.a*iT.a); vM=aM; vS=fract(dot(vec3(i0.w,i1.w,i2.w),vec3(.731,1.313,.417)))*7.;
  gl_Position=uVP*vec4(vW,1.);
}`;
  /* shared by faces and people: line coverage, outline, paper tone, haze */
  const DRAW = `
uniform float uPx; uniform vec3 uKey;
float ln(float d,float px,float w){ return smoothstep(w*.5+.6,w*.5-.4,d/max(px,1e-7)); }
float grid(float x,float gap,float w){ float px=fwidth(x),d=abs(fract(x/gap-.5)-.5)*gap; return ln(d,px,w)*smoothstep(2.5,7.,gap/max(px,1e-7)/uPx); }
float outline(float nv,float gv,float w){ float q=nv*nv,s=q/max(length(vec2(dFdx(q),dFdy(q))),1e-7); return smoothstep(w+.7,w-.4,s)*smoothstep(.62,.3,abs(nv))*smoothstep(.72,.42,gv); }
float sound(vec3 N,vec3 g){ return smoothstep(.5,.78,dot(N,g)); }   // no outline where cloth is sheared past its own normals
vec3 paper(vec3 N,vec3 X,vec3 E,float red,float k){
  float d=max(0.,dot(N,uKey)*.6+.4); vec3 e=E*uLit.x; float l=1.-exp(-dot(e,vec3(.3,.5,.2)));
  vec3 c=vec3(.0006,.0027,.0088)+vec3(.0010,.0036,.0118)*d*d*k+vec3(.0016,.0054,.0168)*l*(.3+.7*d)*k;
  vec3 h=e/max(max(e.r,max(e.g,e.b)),1e-4); c+=h*vec3(1.,.8,.6)*.013*l*clamp((h.r-h.b)*1.3,0.,1.)*k;
  return c+red*vec3(.0200,.0002,.0016)*(.3+.7*d)*(.4+.6*l);
}
vec3 haze(vec3 c,float dist){ return mix(uFog.rgb,c,exp(-dist*uFog.w)); }
`;
  const FS = HEAD + NOISE + INK + DRAW + `
in vec3 vW,vN,vU; in vec4 vC; flat in vec4 vM; flat in float vS; out vec4 o;
uniform sampler2D uRe; uniform float uReK,uScroll,uClip; uniform vec2 uRes; uniform vec4 uPaint; uniform int uGlass;
void main(){
  if(uClip>0.&&vW.y<.004) discard;
  vec3 X=vW,E=uEye-X; float dist=length(E); vec3 Vw=E/dist, g=cross(dFdx(X),dFdy(X)); g=normalize(g+1e-12); if(dot(g,Vw)<0.) g=-g;
  vec3 N=normalize(vN); if(dot(N,g)<0.) N=-N; float nv=max(dot(N,Vw),0.); int P=int(vM.z*255.+.5); float ex=vM.w,gl=vC.a*vC.a*60.;
  vec3 A=vC.rgb,L=reach(X); float red=redness(A),line=0.,soft=0.,refl=0.,tone=1.; vec3 k=ink(A,gl),em=vec3(0.);
  if(P==1){ line=.55*max(grid(X.x,6.,1.1*uPx),grid(X.z,6.,1.1*uPx)); soft=.16*max(grid(X.x,1.5,uPx),grid(X.z,1.5,uPx)); refl=1.; tone=.7; k=vec3(.075,.19,.48); }
  else if(P==6){                                            // the rail car: bare steel, primer, then new paint
    vec3 q=vU; float n=fb(q*1.6),m=fb(q*6.5),b=smoothstep(uPaint.x+.05,uPaint.x-.05,q.x+(m-.5)*.24),a=smoothstep(uPaint.y+.05,uPaint.y-.05,q.x+(n-.5)*.4);
    red=b; vec3 bare=vec3(.07,.17,.42); k=mix(mix(bare,vec3(.36,.60,1.),a),vec3(1.05,.04,.09),b);
    float c=fb(q*vec3(1.1,1.6,1.1)+7.)+.35*fb(q*5.),w=fwidth(c); soft=(1.-max(a,b))*.42*smoothstep(1.3,.2,abs(fract(c*9.)-.5)/max(w*9.,1e-6)/uPx*.7)*smoothstep(.5,.2,w*9.);
    line=.9*smoothstep(1.6*uPx,.4*uPx,abs(q.x+(m-.5)*.24-uPaint.x)/max(fwidth(q.x+(m-.5)*.24),1e-6))*step(.5,abs(N.z)); tone=1.+.8*b;
  }
  else if(P==7){ float c=ex<.5?(abs(N.x)>abs(N.z)?vU.z:vU.x):vU.y,p=ex<.25||ex>.75?.2:.076; if(abs(N.y)>.6&&ex<.5) c=vU.x; soft=.34*max(grid(c,p*2.,uPx),grid(c,p*8.,uPx)); }
  else if(P==8){ vec2 q=vec2(abs(N.x)>abs(N.z)?vU.z:vU.x,vU.y); float r=floor(q.y/.4); float x=q.x+.4*mod(r,2.); float px=fwidth(q.x),d=abs(fract(x/.8-.5)-.5)*.8; soft=.2*max(grid(q.y,.4,uPx),ln(d,px,uPx)*smoothstep(4.,12.,.8/max(px,1e-6)/uPx)); }
  else if(P==9){                                            // the city: a few lit windows in outlined towers
    vec2 s=vec2(2.6,4.2),q=vec2(abs(N.x)>abs(N.z)?X.z:X.x,X.y)/s+vec2(vS*17.,0.),c=floor(q),f=fract(q); float fw=clamp(fwidth(q.x)*1.3,0.,1.),up=step(abs(N.y),.5);
    float lit=step(.8,h1(c+vS*31.)),w=smoothstep(.2,.3,f.x)*smoothstep(.8,.7,f.x)*smoothstep(.3,.4,f.y)*smoothstep(.75,.65,f.y); w=mix(w,.22,fw)*up;
    em+=lit*w*mix(vec3(.3,.55,1.),vec3(1.,.72,.42),step(.72,h1(c*1.7+4.)))*(.12+.6*pow(h1(c+9.),3.)); k=vec3(.09,.2,.42);
  }
  else if(P==10){                                           // molten steel, drawn as current lines
    float t=clamp(ex*vC.a,0.,1.),n=fb(vec3(U_)*vec3(3.,1.1,3.)-vec3(0.,uT*.55,0.)); float c=n*9.+vU.y*3.,w=fwidth(c),v=smoothstep(1.4,.3,abs(fract(c)-.5)/max(w,1e-5)/uPx);
    vec3 hot=mix(vec3(1.,.16,.02),vec3(1.,.62,.22),smoothstep(.45,1.,t)); em=hot*(t*t*(1.1+2.4*smoothstep(.7,1.,t))+v*t*2.6); k=hot*t*3.;
  }
  else if(P==11){                                           // wet road running under the truck
    vec3 q=vec3(X.x+uScroll,0.,X.z); float r=floor(q.z/.34),z=abs(fract(q.z/.34)-.5)*.34,h=h1(vec2(r,3.)),u=q.x/(5.+6.*h)+h*9.,s=smoothstep(.0,.12,fract(u))*smoothstep(.12+.35*h1(vec2(floor(u),r)),.0,fract(u)-.12);
    soft=.5*s*ln(abs(z-.17),fwidth(X.z),uPx)*smoothstep(3.,9.,.34/max(fwidth(X.z),1e-6)/uPx); refl=1.; tone=.7; k=vec3(.16,.33,.64);
  }
  else if(P==17){ line=.42*max(grid(X.x,.6,uPx),grid(X.z,.6,uPx)); refl=1.; tone=.75; k=vec3(.075,.19,.48); }
  else if(P==18){ tone=.5; k=vec3(.1,.22,.46); }
  else if(P==20){                                           // the river, as slow contour lines
    vec3 q=vec3(X.x*.5+uScroll*.5,X.z*.2,uT*.4); float c=X.z*.16+2.4*fb(q*.5)+.8*fb(q*1.7+4.),w=fwidth(c); soft=.42*smoothstep(1.2,.3,abs(fract(c)-.5)/max(w,1e-6)/uPx)*smoothstep(.45,.12,w); k=vec3(.13,.29,.6); tone=.6;
  }
  k=litBy(k,X); vec3 C=paper(N,X,L,red,tone);
  C=max(C,k*max(line,soft)); C=max(C,k*outline(dot(N,Vw),dot(g,Vw),.92*uPx)*(P==10?0.:1.));
  if(gl>.02&&P!=10) em+=ink(A,gl)*min(gl,3.2)*.62*(.55+.45*nv)*smoothstep(-.1,1.5,gl);
  if(refl>0.&&uReK>0.){ vec2 uv=gl_FragCoord.xy/uRes; vec3 c=vec3(0.); float t=h1(gl_FragCoord.xy)*6.283; for(int i=0;i<9;i++){ float a=t+float(i)*2.4,m=sqrt((float(i)+.5)/9.); c+=textureLod(uRe,uv+vec2(cos(a)*.0022,sin(a)*.0085)*m,1.).rgb; } C+=max(c/9.-vec3(.0010,.0044,.0142),0.)*uReK*(.06+.62*pow(1.-nv,2.8)); }
  C=haze(C+em,dist); float a=1.;
  if(uGlass==1){ float l=smoothstep(.47,.5,fract((X.x+X.y*1.3-X.z*.6)*2.2+.2))*smoothstep(.56,.53,fract((X.x+X.y*1.3-X.z*.6)*2.2+.2)); C=vec3(.10,.2,.38)*(.05+.10*l+.4*pow(1.-nv,4.)); a=.16; }
  o=vec4(min(C,vec3(40.)),a);
}`.replace('vec3(U_)', 'vU');
  /* edges: each line is a strip of screen-space width, so it is never thinner than the eye wants */
  const LINE_VS = HEAD + `
layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aC; layout(location=3) in vec4 aM;
layout(location=6) in vec4 i0; layout(location=7) in vec4 i1; layout(location=8) in vec4 i2; layout(location=9) in vec4 iT;
uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uRes; uniform float uPx,uFocus; out vec3 vW; out vec4 vC; out vec2 vQ; flat out float vH,vA;
vec3 at(vec3 p){ vec4 q=vec4(p,1.); return vec3(dot(i0,q),dot(i1,q),dot(i2,q)); }
void main(){
  vec3 a=at(aA),b=at(aB); int c=int(aM.x*255.+.5); float e=float(c&1),s=float((c>>1)&1)*2.-1.,off=float(c>>2); vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.); const float NR=.06;
  if(A.w<NR&&B.w<NR){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; vH=1.; return; }
  if(A.w<NR){ float t=(NR-A.w)/(B.w-A.w); A=mix(A,B,t); a=mix(a,b,t); } else if(B.w<NR){ float t=(NR-B.w)/(A.w-B.w); B=mix(B,A,t); b=mix(b,a,t); }
  vec2 pa=A.xy/A.w*uRes*.5,pb=B.xy/B.w*uRes*.5,d=pb-pa; float L=length(d); d=L>1e-4?d/L:vec2(1.,0.);
  vec3 X=mix(a,b,e); float dist=length(X-uEye),w=aM.y*2.55,rad=aM.z*255./4000.,pr=length(vec3(i0.x,i1.x,i2.x))*rad*uRes.y*uVP[1][1]*.5/dist*1.05;
  float h=.5*uPx*w*clamp(pow(uFocus/dist,.75),.5,1.6); vA=1.;
  if(rad>0.){ vA=smoothstep(1.5*uPx,.8*uPx,pr); if(off>0.) vA=1.-vA; }
  float hh=h+1.; vec2 q=(e<.5?pa:pb)+d*(e*2.-1.)*h*.6+vec2(-d.y,d.x)*(s*hh+(off<.5?0.:off<1.5?-1.:1.)*max(pr-h*.6,0.)); vH=h; vQ=vec2(s*hh,0.);
  // draw a touch nearer than the surface it lies on
  vec4 K=uVP*vec4(X+(uEye-X)*(.0016+(.003+(off>0.?rad:0.))/max(dist,1.)),1.); vec4 Z=e<.5?A:B; gl_Position=vec4(q/(uRes*.5),K.z/K.w,1.)*Z.w;
  vW=X; vC=vec4(pow(aC.rgb,vec3(2.2))*iT.rgb,aM.w*iT.a); vA*=mix(.5,1.,smoothstep(.2,.9,w));
  if(vA<.01) gl_Position=vec4(2.,2.,2.,1.);
}`;
  const LINE_FS = HEAD + INK + `
in vec3 vW; in vec4 vC; in vec2 vQ; flat in float vH,vA; out vec4 o; uniform float uClip; uniform vec4 uPaint; uniform int uPainted;
void main(){
  if(uClip>0.&&vW.y<-.002) discard; float gl=vC.a*vC.a*60.; vec3 k=ink(vC.rgb,gl);
  if(uPainted==1&&redness(vC.rgb)>.5) k=mix(mix(vec3(.09,.22,.52),vec3(.36,.60,1.),smoothstep(uPaint.y+.05,uPaint.y-.05,vW.x)),vec3(1.05,.04,.09),smoothstep(uPaint.x+.06,uPaint.x-.06,vW.x));
  k=litBy(k,vW)*(1.+min(gl,1.)); float a=smoothstep(vH+.55,vH-.45,abs(vQ.x))*min(1.,vH*2.+.25)*vA;
  float d=length(vW-uEye); o=vec4(mix(uFog.rgb,k,exp(-d*uFog.w))*a,0.);
}`;
  /* people: four bones to a vertex, isolines on the resting body so they ride with it */
  const MAN_VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aJ; layout(location=3) in vec4 aW; layout(location=4) in vec3 aQ; layout(location=5) in float aE; layout(location=6) in vec4 aC; layout(location=7) in vec4 aK;
uniform mat4 uVP; uniform mat4 uB[${NB}]; out vec3 vW,vN,vR,vP; out float vE; out vec4 vC; flat out ivec4 vK;
void main(){
  mat4 m=uB[int(aJ.x)]*aW.x+uB[int(aJ.y)]*aW.y+uB[int(aJ.z)]*aW.z+uB[int(aJ.w)]*aW.w; vec4 p=m*vec4(aP,1.); vW=p.xyz; vN=mat3(m)*aN; vR=aP; vP=aQ; vE=aE; vC=vec4(pow(aC.rgb,vec3(2.2)),aC.a); vK=ivec4(aK*255.+.5); gl_Position=uVP*p;
}`;
  const MAN_FS = HEAD + INK + DRAW + `
in vec3 vW,vN,vR,vP; in float vE; in vec4 vC; flat in ivec4 vK; out vec4 o; uniform float uClip,uFig,uSpace;
// lines every g metres, doubled or halved so they keep an even spacing on the page,
// and opened up again where a limb points at the camera and would pack them solid
float iso(float x,float px,float s0,float w){
  float L=max(0.,log2(max(max(uFig*uSpace,min(px*uPx*3.6,s0*8.))/s0,1e-3))),l=floor(L),f=L-l,a=s0*exp2(l),b=a*2.,d1=abs(fract(x/a-.5)-.5)*a,d2=abs(fract(x/b-.5)-.5)*b;
  float n=smoothstep(1.6,3.6,a/max(px,1e-7)/uPx); return max(ln(d1,px,w)*(1.-smoothstep(.35,1.,f))*n,ln(d2,px,w)*smoothstep(1.3,3.,b/max(px,1e-7)/uPx));
}
float near(float d,float w){ return ln(abs(d),fwidth(d),w); }
float bx(vec2 p,vec2 h,float r){ vec2 q=abs(p)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  if(uClip>0.&&vW.y<.004) discard;
  vec3 X=vW,E=uEye-X; float dist=length(E); vec3 Vw=E/dist,g=cross(dFdx(X),dFdy(X)); g=normalize(g+1e-12); if(dot(g,Vw)<0.) g=-g;
  vec3 N=normalize(vN); float back=dot(N,g)<0.?1.:0.; if(back>0.) N=-N; float nv=max(dot(N,Vw),0.);
  int kind=vK.x; float part=float(vK.y)/255.,iw=float(vK.z)/100.; vec3 A=vC.rgb,L=reach(X); float red=redness(A);
  float kd=max(0.,dot(N,uKey)*.7+.3),l=1.-exp(-dot(L*uLit.x,vec3(.3,.5,.2))); float sh=clamp(.10+.75*kd*kd+.45*l*kd,0.,1.);
  // hoops and lengths
  float f=vP.x,pf=length(vec2(dFdx(f),dFdy(f))); vec2 r=vP.yz; float rr=dot(r,r),pt=length(r.x*vec2(dFdx(r.y),dFdy(r.y))-r.y*vec2(dFdx(r.x),dFdy(r.x)))/max(rr,1e-6),th=atan(r.y,r.x);
  float rad=.075,wire_=1.; float w=uPx*mix(.45,.85,sh); float hoop=iso(f,pf,.011,w),len=iso(th*rad,pt*rad,.0147262,w);
  if(kind==3||kind==4) len=iso(th*.055,pt*.055,.0107992,w);
  if(kind==8) hoop=0.; if(kind==3) wire_=.62; float wire=max(hoop,len*.72)*mix(.10,.52,sh)*iw*wire_;
  // the cut of the clothes
  float cut=0.; vec3 q=vR; float ax=abs(q.x);
  if(kind==1&&q.z>0.){ if(ax<.2&&q.y<1.5){ cut=near(q.x-.012,uPx); cut=max(cut,.7*near(bx(vec2(ax-.082,q.y-1.285),vec2(.043,.055),.012),uPx)*step(1.2,q.y)); } }
  float web=0.;
  if(kind==1&&part>.5){                                     // fall-arrest harness, stitched to the body so it moves with it
    float d=q.z>-.02?abs(ax-.090-.024*smoothstep(1.24,1.0,q.y))-.0135:(q.y>1.315?abs(ax-.092*smoothstep(1.30,1.47,q.y))-.0135:abs(ax-(1.315-q.y)*.44)-.0135); if(q.z>.0&&ax<.09) d=min(d,abs(q.y-1.283)-.0105);
    if(q.z<-.02) d=min(d,length(vec2(q.x,q.y-1.325))-.030); float pd=fwidth(d); web=smoothstep(pd,-pd,d); cut=mix(cut,0.,web); cut=max(cut*(1.-web),near(d,1.1*uPx)*1.5); red=max(red,max(web,near(d,1.1*uPx)));
  }
  if(kind==2){ if(q.y>.86){ if(q.z>0.) cut=max(.8*near(q.x,uPx)*step(.875,q.y)*step(q.y,.975),.7*near(ax-.112-(1.-q.y)*.35,uPx)*step(.9,q.y)*step(ax,.17)); else cut=.7*near(bx(vec2(ax-.075,q.y-.885),vec2(.052,.058),.012),uPx); } else cut=.8*near(q.z-part+.5,uPx)*step(.0,q.x*sign(q.x)-.1); }
  if(kind==3&&q.z>.03){
    float x=ax-.0312,lid=q.y-1.6712-.0050*(1.-x*x/.00021),low=q.y-1.6655+.0032*(1.-x*x/.00021),in_=step(abs(x),.0140); cut=max(near(lid,1.1*uPx),.45*near(low,.8*uPx))*in_;
    cut=max(cut,.8*near(q.y-1.6855-.0032*(1.-pow((ax-.034)/.019,2.)),1.3*uPx)*step(.013,ax)*step(ax,.050)); cut=max(cut,.75*near(q.y-1.5995-abs(q.x)*.04,uPx)*step(ax,.0225)); cut=max(cut,.4*near(q.y-1.5865,.8*uPx)*step(ax,.011)); cut*=smoothstep(.0022,.0009,fwidth(q.y));
  }
  if(kind==5){                                              // hi-vis vest: zip, tape and pockets
    float t=max(smoothstep(.026,.024,abs(q.y-1.02)),smoothstep(.026,.024,abs(q.y-1.16))); t=max(t,smoothstep(.024,.022,abs(ax-.108))*step(1.16,q.y)); float te=max(max(near(abs(q.y-1.02)-.025,uPx),near(abs(q.y-1.16)-.025,uPx)),near(abs(ax-.108)-.023,uPx)*step(1.185,q.y));
    cut=te; wire*=1.-t; if(q.z>0.) cut=max(cut,near(q.x,uPx)); vec3 C=paper(N,X,L,0.,1.4)+t*vec3(.20,.34,.62)*(.10+.62*pow(nv,3.))*(.35+.65*sh); vec3 k=litBy(vec3(1.10,.055,.11),X),kt=litBy(vec3(.7,.9,1.2),X);
    C+=(1.-t)*vec3(.050,.0006,.0050)*(.2+.8*sh); C=max(C,k*wire*1.25); C=max(C,kt*cut*.8); C=max(C,k*1.15*max(outline(dot(N,Vw),dot(g,Vw),1.2*uPx)*sound(N,g),ln(vE,fwidth(vE),2.4*uPx))); if(back>0.) C*=.4; o=vec4(haze(C,dist),1.); return;
  }
  if(kind==6){ if(q.y<1.0) cut=max(near(bx(vec2(q.x,q.y-.86),vec2(.1,.075),.02),uPx),near(q.x,uPx)*step(abs(q.y-.86),.075)); }
  vec3 k=mix(ink(A,0.),vec3(.62,.82,1.12),redness(A)>.5?0.:.7); if(kind==1&&part>.5){ k=mix(k,vec3(1.10,.055,.11),red); wire*=1.-web; } k=litBy(k,X)*1.15;
  vec3 C=paper(N,X,L,red,1.2)+vec3(.0030,.0085,.0235)*sh*sh*1.7; if(red>.5) C+=vec3(.036,.0,.004)*sh;
  if(back>0.){ C*=.35; wire*=.3; }
  C=max(C,k*wire); C=max(C,k*cut*(kind==3?.95:.62)); C=max(C,k*1.05*max(outline(dot(N,Vw),dot(g,Vw),1.15*uPx)*sound(N,g),(kind==1||kind==10?.62:.8)*ln(vE,fwidth(vE),1.7*uPx)));
  o=vec4(haze(C,dist),1.);
}`;
  const QUAD_VS = HEAD + `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;
  const SKY_FS = HEAD + NOISE + `in vec2 uv; out vec4 o; uniform mat4 uIVP; uniform vec3 uEye,uMoon,uSun; uniform vec4 uFog; uniform int uSky; uniform float uPx;
void main(){
  vec4 q=uIVP*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye),c=uFog.rgb; float y=d.y;
  if(uSky==1) y+=.086;                                       // the ground runs out short of the true horizon
  if(uSky>0){
    c=mix(vec3(.0026,.0092,.030),vec3(.0006,.0025,.0085),smoothstep(-.02,.38,y));
    vec3 q3=d*170.,s=floor(q3),f3=fract(q3)-.5; float star=step(.9955,h1(s.xy+s.z*17.))*smoothstep(.06,.0,dot(f3,f3))*smoothstep(.05,.35,y)*h1(s.yz);
    if(uSky==1){                                            // last light: the horizon as a stack of fine lines
      float az=max(0.,dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(uMoon.x,0.,uMoon.z)))),g=exp(-max(y,0.)*9.)*pow(az,2.); c+=g*exp(-max(y,0.)*14.)*vec3(.034,.0025,.009)+exp(-max(y,0.)*22.)*vec3(.006,.016,.044);
      float t=20.*log(1.+max(y,0.)*7.)+1.1*fb(vec3(d.x*2.6,y*5.,2.)),w=fwidth(t); c+=smoothstep(1.15,.25,abs(fract(t)-.5)/max(w,1e-5)/uPx)*step(.0,y)*exp(-y*6.)*mix(vec3(.016,.044,.12),vec3(.30,.016,.034),clamp(g*1.5,0.,1.));
    } else {
      // the hero's moon: a soft disc in tonight's phase, earthshine on the dark side, a hairline limb, a low halo
      vec3 m=normalize(uMoon); float k=acos(clamp(dot(d,m),-1.,1.)),R=.0215,w=fwidth(k),full=.5+.5*uSun.z; vec3 a=normalize(cross(m,vec3(0.,1.,0.))),b=cross(a,m); vec2 p=vec2(dot(d,a),dot(d,b))/R;
      float disc=smoothstep(.75*w,-.75*w,k-R); c+=vec3(.03,.06,.12)*exp(-k*5.)*.6+vec3(.030,.044,.078)*exp(-max(k-R,0.)/R*1.15)*(.12+.88*full)*(1.-.62*disc);
      if(disc>0.){
        vec3 n=vec3(p,sqrt(max(0.,1.-dot(p,p)))); float day=smoothstep(-.03,.16,dot(n,uSun)),sea=smoothstep(.40,.62,fb(n*3.1+vec3(5.,2.,9.))),fine=vn(n*9.+vec3(3.,7.,1.));
        vec3 s=mix(c+vec3(.0022,.0040,.0090)*(.7+.6*(1.-sea)),vec3(.124,.170,.284)*(1.-.40*sea)*(.86+.28*fine)*(.80+.20*n.z),day); star*=1.-disc; c=mix(c,s,disc);
      }
      c+=smoothstep(1.2*uPx,.2*uPx,abs(k-R)/max(w,1e-6))*vec3(.10,.14,.225)*mix(.16,1.,smoothstep(-.45,.35,dot(p/max(length(p),1e-4),uSun.xy)+.35*uSun.z));
    }
    c+=star*vec3(.4,.55,.8)*.9;
  }
  o=vec4(c,0.); }`;
  const PART_VS = HEAD + `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; uniform mat4 uV,uP; out vec2 q; out vec4 vC; flat out int kind; out float vz; out float vs;
void main(){
  vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; q=k; vC=c; kind=int(b.w+.5); vs=fract(a.x*.37+a.y*.71+a.z*.13)*9.; vec4 p=uV*vec4(a.xyz,1.);
  if(kind==1){ vec4 t=uV*vec4(a.xyz-b.xyz,1.); vec2 d=p.xy/-p.z-t.xy/-t.z; d=length(d)<1e-6?vec2(0.,1.):normalize(d); vec4 m=mix(t,p,k.y*.5+.5); m.xy+=vec2(-d.y,d.x)*k.x*a.w+d*k.y*a.w; p=m; }
  else { float r=b.x,s=sin(r),o=cos(r); p.xy+=mat2(o,s,-s,o)*k*a.w; }
  vz=-p.z; gl_Position=uP*p;
}`;
  /* 0 glow, 1 streak, 2 smoke: drawn as drifting contour lines */
  const PART_FS = HEAD + NOISE + `in vec2 q; in vec4 vC; flat in int kind; in float vz; in float vs; out vec4 o; uniform sampler2D uD; uniform vec2 uRes,uNF; uniform float uPx;
void main(){
  float r=dot(q,q); if(kind!=1&&r>1.) discard;
  float z=texelFetch(uD,ivec2(gl_FragCoord.xy),0).r, L=2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x));
  if(vz>L+.02&&kind!=2) discard;
  if(kind==0){ float g=exp(-r*5.)-.0067; o=vec4(vC.rgb*g,0.); }
  else if(kind==1){ float g=exp(-q.x*q.x*4.)*smoothstep(-1.,.7,q.y)*smoothstep(1.,.86,q.y); o=vec4(vC.rgb*g,0.); }
  else { float n=fb(vec3(q*1.1+vs,vs+uT*.1))+.3*fb(vec3(q*2.6-vs,uT*.16)),h=n*6.,l=smoothstep(1.4,.3,abs(fract(h)-.5)/max(fwidth(h),1e-4)/uPx),g=smoothstep(1.,.1,r)*vC.a*clamp((L-vz)*1.1,0.,1.)*clamp(vz*.7-.5,0.,1.); o=vec4(vC.rgb*g*(.10+.95*l*smoothstep(.75,.3,n)),0.); }
}`;
  const DOWN_FS = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D uC; uniform vec2 uPx2; uniform float uThr;
vec3 t(vec2 d){ return min(textureLod(uC,uv+d*uPx2,0.).rgb,vec3(20.)); }
void main(){ vec3 a=t(vec2(-1.,-1.))+t(vec2(1.,-1.))+t(vec2(-1.,1.))+t(vec2(1.,1.)),b=t(vec2(-2.,0.))+t(vec2(2.,0.))+t(vec2(0.,-2.))+t(vec2(0.,2.)),c=t(vec2(-2.,-2.))+t(vec2(2.,-2.))+t(vec2(-2.,2.))+t(vec2(2.,2.)); vec3 r=a*.125+b*.0625+c*.03125+t(vec2(0.))*.125; if(uThr>0.){ float l=max(r.r,max(r.g,r.b)); r*=max(0.,l-uThr)/max(l,1e-4); } o=vec4(r,1.); }`;
  const UP_FS = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D uC; uniform vec2 uPx2; void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s+=textureLod(uC,uv+vec2(float(x),float(y))*uPx2,0.).rgb*(x==0?2.:1.)*(y==0?2.:1.); o=vec4(s/16.,1.); }`;
  const OUT_FS = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D uC,uG; uniform float uGlow,uExp,uShow,uT2;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  vec3 c=textureLod(uC,uv,0.).rgb+textureLod(uG,uv,0.).rgb*uGlow; vec2 q=uv-.5; float vg=1.-dot(q,q)*.75; c*=uExp*vg;
  c=1.-exp(-c*1.35); c=pow(c,vec3(1./2.2)); c=mix(vec3(.0314,.0745,.1333),c,uShow); c+=(h(gl_FragCoord.xy+uT2)-.5)/200.; o=vec4(c,1.);
}`;

  /* ------------------------------------------------------------------- engine */
  class Item {
    constructor(E, geo, o) {
      const gl = E.gl, n = o.n || 1;
      this.E = E; this.n = n; this.count = n; this.o = o; this.on = true; this.glass = !!o.glass; this.mirror = o.mirror !== false; this.painted = !!o.painted;
      this.data = new Float32Array(n * 16); for (let i = 0; i < n; i++) this.set(i, M.id());
      const mesh = geo.vbo ? geo : E.upload(geo); this.mesh = mesh;
      this.ibo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo); gl.bufferData(gl.ARRAY_BUFFER, this.data, n > 1 && !o.live ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      this.vao = E.vao(mesh, this.ibo); this.lvao = mesh.ln ? E.vao(mesh, this.ibo, true) : null; this.dirty = false;
    }
    set(i, m, t) {
      const d = this.data, o = i * 16;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[o + r * 4 + c] = m[c * 4 + r];
      if (t) { d[o + 12] = t[0]; d[o + 13] = t[1]; d[o + 14] = t[2]; d[o + 15] = t[3] === undefined ? 1 : t[3]; } else if (!d[o + 15] && !this.vao) d.fill(1, o + 12, o + 16);
      this.dirty = true; return this;
    }
    tint(i, r, g, b, a = 1) { const o = i * 16 + 12, d = this.data; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a; this.dirty = true; }
    glow(i, a) { this.data[i * 16 + 15] = a; this.dirty = true; }
    flush() { if (!this.dirty) return; const gl = this.E.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.ibo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data); this.dirty = false; }
  }

  class Stage {
    constructor(E) { this.E = E; this.items = []; this.figs = []; this.lights = []; this.pd = new Float32Array(MAXP * 12); this.np = 0; this.env = {}; this.look = {}; this.scroll = 0; this.paint = [0, 0, 0, 0]; }
    add(make, o = {}) { let g = make; if (typeof make === 'function') { g = new Geo(); if (o.lines === false) g.lines = false; make(g); } const it = new Item(this.E, g, o); this.items.push(it); return it; }
    person(key, kit, o = {}) { const f = new S.Figure(this, key, kit, o); this.figs.push(f); return f; }
    /* pos, col (linear), i (strength), range; dir + cone [outer, inner] half-angles in degrees for a spot; sun:true for directional. */
    light(o) { o = Object.assign({ pos: [0, 5, 0], col: [1, 1, 1], i: 10, range: 20, dir: [0, -1, 0], cone: null, sun: false, on: 1 }, o); if (typeof o.col === 'string') o.col = S.lin(o.col); this.lights.push(o); return o; }
    /* particles: kind 0 glow, 1 streak, 2 smoke */
    puff(p, size, col, kind = 0, v = [0, 0, 0], a = 0) { if (this.np >= MAXP) return; const d = this.pd, o = this.np++ * 12; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = size; d[o + 4] = v[0]; d[o + 5] = v[1]; d[o + 6] = v[2]; d[o + 7] = kind; d[o + 8] = col[0]; d[o + 9] = col[1]; d[o + 10] = col[2]; d[o + 11] = a; }
  }

  class Engine {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('no webgl2');
      this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
      this.par = gl.getExtension('KHR_parallel_shader_compile');
      this.canvas = canvas; this.figs = new Map(); this.w = this.h = 0; this.sceneT = 0; this.px = 2; this.show = 1;
      this.q = { msaa: 4, refl: .5, glow: true };
      const P = this.P = {}, add = (n, v, f) => { P[n] = this.link(v, f); };
      add('main', VS, FS); add('line', LINE_VS, LINE_FS); add('man', MAN_VS, MAN_FS); add('sky', QUAD_VS, SKY_FS); add('part', PART_VS, PART_FS); add('down', QUAD_VS, DOWN_FS); add('up', QUAD_VS, UP_FS); add('out', QUAD_VS, OUT_FS);
      this.empty = gl.createVertexArray();
      this.noise();
      this.pbo = gl.createBuffer(); this.pvao = gl.createVertexArray(); gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbo); gl.bufferData(gl.ARRAY_BUFFER, MAXP * 48, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
      gl.bindVertexArray(null);
    }
    link(v, f) {
      const gl = this.gl, p = gl.createProgram(), s = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, c]) => { const x = gl.createShader(t); gl.shaderSource(x, c); gl.compileShader(x); gl.attachShader(p, x); return x; });
      gl.linkProgram(p); return { p, s, u: null };
    }
    /* true once every program has linked; throws if one failed */
    ready() {
      if (this.ok) return true; const gl = this.gl;
      for (const k in this.P) { const r = this.P[k]; if (this.par && !gl.getProgramParameter(r.p, this.par.COMPLETION_STATUS_KHR)) return false; }
      for (const k in this.P) {
        const r = this.P[k]; if (!gl.getProgramParameter(r.p, gl.LINK_STATUS)) throw new Error(k + ': ' + r.s.map(x => gl.getShaderInfoLog(x)).join('\n') + gl.getProgramInfoLog(r.p));
        r.u = {}; const n = gl.getProgramParameter(r.p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(r.p, i); r.u[a.name.replace('[0]', '')] = gl.getUniformLocation(r.p, a.name); }
      }
      return this.ok = true;
    }
    noise() {
      const gl = this.gl, n = 64, R = new Float32Array(n * n * n), d = new Uint8Array(n * n * n * 2); let s = 1337;
      for (let i = 0; i < R.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; R[i] = s / 4294967296; }
      const at = (x, y, z) => R[(x & 63) + n * ((y & 63) + n * (z & 63))];
      // tileable fractal noise: lattices of 4, 8, 16 and 32 cells
      const oct = [4, 8, 16, 32], amp = [.5, .27, .15, .08];
      for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
        let v = 0;
        for (let o = 0; o < 4; o++) {
          const c = oct[o], k = n / c, fx = x / k, fy = y / k, fz = z / k, ix = fx | 0, iy = fy | 0, iz = fz | 0; let a = fx - ix, b = fy - iy, e = fz - iz; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); e = e * e * (3 - 2 * e);
          const g = (p, q, r) => at((ix + p) % c + o * 9, (iy + q) % c + o * 5, (iz + r) % c + o * 3), l = (p, q, t) => p + (q - p) * t;
          v += amp[o] * l(l(l(g(0, 0, 0), g(1, 0, 0), a), l(g(0, 1, 0), g(1, 1, 0), a), b), l(l(g(0, 0, 1), g(1, 0, 1), a), l(g(0, 1, 1), g(1, 1, 1), a), b), e);
        }
        d[i * 2] = R[i] * 255; d[i * 2 + 1] = S.clamp((v - .5) * 1.75 + .5) * 255;
      }
      const t = this.nt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, n, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_3D);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
    }
    upload(g) {
      const gl = this.gl, m = { n: g.ix.length };
      gl.bindVertexArray(null);
      m.vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(g.buf, 0, g.n * STRIDE), gl.STATIC_DRAW);
      m.ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.ix), gl.STATIC_DRAW);
      const src = g.ln, L = []; for (let i = 0; i < src.length; i += LINE) { const q = src.slice(i, i + LINE); L.push(...q, 0); if (q[7] >> 16) L.push(...q, 4, ...q, 8); }      // a rod is a line far off and two sides close up
      const W = LINE + 1, n = L.length / W;
      if (n) {                                              // four corners and two triangles a line
        const b = new ArrayBuffer(n * 4 * 32), f = new Float32Array(b), u = new Uint8Array(b), w = new Uint32Array(b), ix = new Uint32Array(n * 6);
        for (let i = 0; i < n; i++) { const s = i * W; for (let c = 0; c < 4; c++) { const o = (i * 4 + c) * 8; for (let k = 0; k < 6; k++) f[o + k] = L[s + k]; w[o + 6] = L[s + 6]; const x = L[s + 7], q = (o + 7) * 4; u[q] = c | L[s + 8]; u[q + 1] = x >> 8 & 255; u[q + 2] = x >> 16 & 255; u[q + 3] = x & 255; } ix.set([0, 1, 2, 2, 1, 3].map(k => i * 4 + k), i * 6); }
        m.ln = n * 6; m.lbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, m.lbo); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); m.lib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.lib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
      }
      return m;
    }
    vao(mesh, inst, lines) {
      const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, lines ? mesh.lbo : mesh.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lines ? mesh.lib : mesh.ibo);
      const A = lines ? [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.FLOAT, false, 12], [2, 4, gl.UNSIGNED_BYTE, true, 24], [3, 4, gl.UNSIGNED_BYTE, true, 28]]
        : [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 4, gl.UNSIGNED_BYTE, true, 20], [4, 3, gl.FLOAT, false, 24]];
      for (const [i, n, t, z, o] of A) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, z, lines ? 32 : STRIDE, o); }
      gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(6 + i); gl.vertexAttribPointer(6 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(6 + i, 1); }
      gl.bindVertexArray(null); return v;
    }
    /* a body, grown once per outfit: see people.js for the vertex layout */
    figure(key, kit) {
      let f = this.figs.get(key); if (f) return f; const gl = this.gl, g = S.growFigure(kit); f = { n: g.ix.length, gear: g.gear };
      f.vao = gl.createVertexArray(); gl.bindVertexArray(f.vao); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, g.data, gl.STATIC_DRAW); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.ix, gl.STATIC_DRAW);
      for (const [i, n, t, z, o] of [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.SHORT, true, 12], [2, 4, gl.UNSIGNED_BYTE, false, 20], [3, 4, gl.UNSIGNED_BYTE, true, 24], [4, 3, gl.FLOAT, false, 28], [5, 1, gl.FLOAT, false, 40], [6, 4, gl.UNSIGNED_BYTE, true, 44], [7, 4, gl.UNSIGNED_BYTE, true, 48]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, z, 52, o); }
      gl.bindVertexArray(null); this.figs.set(key, f); return f;
    }

    /* ---- targets */
    tex(w, h, fmt, filter, mips) {
      const gl = this.gl, t = gl.createTexture(), F = { col: this.hdr ? gl.RGBA16F : gl.RGBA8, depth: gl.DEPTH_COMPONENT24 }[fmt];
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips || 1, F, w, h);
      const f = filter === 'near' ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.trash.push(() => gl.deleteTexture(t)); return t;
    }
    fbo(color, depth) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); this.trash.push(() => gl.deleteFramebuffer(f)); return f; }
    size(w, h, px) {
      this.px = px || this.px; w = Math.max(64, w | 0); h = Math.max(64, h | 0); if (w === this.w && h === this.h && !this.stale) return; this.stale = false;
      const gl = this.gl, fmt = this.hdr ? gl.RGBA16F : gl.RGBA8; (this.trash || []).forEach(f => f()); this.trash = []; this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
      const rb = (f, W, H, s) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (s) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, f, W, H); this.trash.push(() => gl.deleteRenderbuffer(r)); return r; };
      const T = this.T = {}, ms = Math.min(this.q.msaa, gl.getParameter(gl.MAX_SAMPLES)), hw = w >> 1, hh = h >> 1;
      T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); this.trash.push(() => gl.deleteFramebuffer(T.ms));
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(fmt, w, h, ms)); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, w, h, ms));
      T.col = this.tex(w, h, 'col'); T.dep = this.tex(w, h, 'depth', 'near'); T.res = this.fbo(T.col, T.dep); T.colF = this.fbo(T.col);
      T.bl = []; for (let i = 0, a = hw, b = hh; i < 5 && b > 6; i++, a >>= 1, b >>= 1) { const t = this.tex(a, b, 'col'); T.bl.push({ t, f: this.fbo(t), w: a, h: b }); }
      const rw = this.q.refl ? Math.max(32, w * this.q.refl | 0) : 4, rh = this.q.refl ? Math.max(32, h * this.q.refl | 0) : 4;
      T.re = this.tex(rw, rh, 'col', 'lin', Math.floor(Math.log2(Math.max(rw, rh))) + 1); T.reF = this.fbo(T.re); T.rw = rw; T.rh = rh;
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24, rw, rh));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /* ---- drawing */
    use(n) { const p = this.P[n]; this.gl.useProgram(p.p); this.U = p.u; this.unit = 0; return p.u; }
    bind(name, t, target) { const gl = this.gl; if (!this.U[name]) return; gl.activeTexture(gl.TEXTURE0 + this.unit); gl.bindTexture(target || gl.TEXTURE_2D, t); gl.uniform1i(this.U[name], this.unit++); }
    f1(n, v) { if (this.U[n]) this.gl.uniform1f(this.U[n], v); } i1(n, v) { if (this.U[n]) this.gl.uniform1i(this.U[n], v); }
    f2(n, a, b) { if (this.U[n]) this.gl.uniform2f(this.U[n], a, b); } f3(n, v) { if (this.U[n]) this.gl.uniform3f(this.U[n], v[0], v[1], v[2]); } f4(n, v) { if (this.U[n]) this.gl.uniform4f(this.U[n], v[0], v[1], v[2], v[3]); }
    m4(n, v) { if (this.U[n]) this.gl.uniformMatrix4fv(this.U[n], false, v); }
    quad(f, w, h) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    /* the uniforms every drawn thing shares */
    common(st, p) {
      const e = st.env, k = st.look, gl = this.gl; this.bind('uN', this.nt, gl.TEXTURE_3D); this.f1('uT', this.sceneT); this.i1('uSky', e.sky || 0); this.f3('uMoon', e.moon || [0, .4, -1]); this.f3('uSun', e.sun || [0, 0, 1]);
      this.f3('uEye', p.eye); this.m4('uVP', p.vp); this.f2('uRes', p.w, p.h); this.f1('uPx', p.px); this.f4('uFog', e.fog); this.f3('uKey', this.key); this.f2('uLit', k.light || .3, k.dim === undefined ? .42 : k.dim); this.f1('uClip', p.mirror ? 1 : 0); this.f4('uPaint', st.paint); this.f1('uScroll', st.scroll); this.f1('uFocus', p.focus);
      const n = this.L.length, a = this.la || (this.la = [0, 1, 2, 3].map(() => new Float32Array(MAXL * 4))), c = Math.PI / 180;
      for (let i = 0; i < n; i++) {
        const l = this.L[i], o = i * 4, q = l.i * l.on; a[0].set([l.pos[0], l.pos[1], l.pos[2], l.range], o); a[1].set([l.col[0] * q, l.col[1] * q, l.col[2] * q, l.sun ? 2 : l.cone ? 1 : 0], o);
        const d = V.unit(l.dir); a[2].set([d[0], d[1], d[2], l.cone ? Math.cos(l.cone[0] * c) : -1], o); a[3].set([l.cone ? Math.cos(l.cone[1] * c) : 1, 0, 0, 0], o);
      }
      this.i1('uNL', n); ['uL0', 'uL1', 'uL2', 'uL3'].forEach((u, i) => { if (this.U[u]) gl.uniform4fv(this.U[u], a[i]); });
    }
    faces(st, p, glass) {
      const gl = this.gl; this.use('main'); this.common(st, p); this.i1('uGlass', glass ? 1 : 0); this.bind('uRe', p.mirror ? this.blank() : this.T.re); this.f1('uReK', p.mirror || !this.q.refl ? 0 : st.env.mirror || 0);
      for (const it of st.items) { if (!it.on || !it.count || it.glass !== !!glass || (p.mirror && !it.mirror)) continue; gl.bindVertexArray(it.vao); gl.drawElementsInstanced(gl.TRIANGLES, it.mesh.n, gl.UNSIGNED_INT, 0, it.count); }
    }
    people(st, p) {
      const gl = this.gl; if (!st.figs.length) return; this.use('man'); this.common(st, p); this.f1('uSpace', (st.look.wire || 4.6) * p.px / (p.h * p.vp1));
      for (const f of st.figs) { if (!f.on) continue; this.m4('uB', f.bones); this.f1('uFig', V.len(V.sub(f.mid, p.eye)) * 2 / f.size); gl.bindVertexArray(f.mesh.vao); gl.drawElements(gl.TRIANGLES, f.mesh.n, gl.UNSIGNED_INT, 0); }
    }
    edges(st, p) {                                          // overlapping lines keep the brighter, so joins and crowds never burn out
      const gl = this.gl; gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); this.use('line'); this.common(st, p);
      for (const it of st.items) if (it.on && it.count && it.lvao && !(p.mirror && !it.mirror)) { this.i1('uPainted', it.painted ? 1 : 0); gl.bindVertexArray(it.lvao); gl.drawElementsInstanced(gl.TRIANGLES, it.mesh.ln, gl.UNSIGNED_INT, 0, it.count); }
      gl.blendEquation(gl.FUNC_ADD); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    /* cam: { eye, at, fov (deg), focus } */
    render(st, cam, t) {
      const gl = this.gl, T = this.T, w = this.w, h = this.h, q = this.q, e = st.env, k = st.look;
      this.sceneT = t; this.L = st.lights.filter(l => l.i * l.on > 0).slice(0, MAXL); for (const it of st.items) it.flush();
      const near = k.near || .25, far = k.far || 160, fov = cam.fov * Math.PI / 180, asp = w / h;
      // hold the width of the shot when the stage is narrower than the plate it was framed for
      const fv = asp < 1.45 ? 2 * Math.atan(Math.tan(fov / 2) * Math.min(1.35, 1.45 / asp)) : fov;
      const view = M.look(cam.eye, cam.at, cam.up), proj = M.persp(fv, asp, near, far), vp = M.mul(proj, view), fwd = V.unit(V.sub(cam.at, cam.eye)), side = V.unit(V.cross(fwd, [0, 1, 0]));
      this.key = V.unit(V.add(V.add(V.mul(side, k.key ? k.key[0] : -.75), [0, k.key ? k.key[1] : .7, 0]), V.mul(fwd, -(k.key ? k.key[2] : .55))));
      const p = { eye: cam.eye, vp, w, h, px: this.px * .92, focus: cam.focus || 9, vp1: proj[5] };
      gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
      const sky = (iv, r) => { this.use('sky'); this.common(st, r); this.m4('uIVP', iv); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };

      if (q.refl && e.mirror) {                             // the drawing, mirrored in its floor
        const mvp = M.mul(vp, M.scale(1, -1, 1)), m = Object.assign({}, p, { eye: [cam.eye[0], -cam.eye[1], cam.eye[2]], vp: mvp, w: T.rw, h: T.rh, px: p.px * T.rw / w * 1.5, mirror: true });
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.reF); gl.viewport(0, 0, T.rw, T.rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        this.faces(st, m); this.people(st, m); sky(M.inv(mvp), m); this.edges(st, m); gl.bindTexture(gl.TEXTURE_2D, T.re); gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.faces(st, p); this.people(st, p); sky(M.inv(vp), p); this.edges(st, p);
      if (st.items.some(i => i.glass && i.on)) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); this.faces(st, p, true); gl.depthMask(true); gl.disable(gl.BLEND); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.res); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.disable(gl.DEPTH_TEST);
      if (st.np) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.pbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, st.pd, 0, st.np * 12); this.use('part'); this.bind('uN', this.nt, gl.TEXTURE_3D); this.f1('uT', t); this.bind('uD', T.dep); this.f2('uNF', near, far); this.f2('uRes', w, h); this.f1('uPx', p.px); this.m4('uV', view); this.m4('uP', proj);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, T.colF); gl.viewport(0, 0, w, h); gl.bindVertexArray(this.pvao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, st.np); gl.disable(gl.BLEND);
      }
      let src = T.col, sw = w, sh = h; T.bl.forEach((b, i) => { this.use('down'); this.bind('uC', src); this.f2('uPx2', 1 / sw, 1 / sh); this.f1('uThr', i ? 0 : k.thr || .3); this.quad(b.f, b.w, b.h); src = b.t; sw = b.w; sh = b.h; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = T.bl.length - 1; i > 0; i--) { const a = T.bl[i], b = T.bl[i - 1]; this.use('up'); this.bind('uC', a.t); this.f2('uPx2', 1 / a.w, 1 / a.h); this.quad(b.f, b.w, b.h); } gl.disable(gl.BLEND);
      this.use('out'); this.bind('uC', T.col); this.bind('uG', T.bl[0].t); this.f1('uGlow', k.glow || .14); this.f1('uExp', k.exp || 1); this.f1('uShow', this.show); this.f1('uT2', (t * 24 | 0) % 97); this.quad(null, w, h);
      gl.bindVertexArray(null);
    }
    blank() { if (!this.bt) { const gl = this.gl; this.bt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.bt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } return this.bt; }
  }
  Object.assign(S, { Engine, Stage, MAXP });
})();
