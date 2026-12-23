'use strict';
// All GLSL. No libraries. `SURF` must stay in step with src/wave.js.
const GL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float PI=3.14159265;
const vec3 SUN=normalize(vec3(.60,.40,-.70));
const vec3 SUNC=vec3(1.,.86,.66);
float sat(float x){return clamp(x,0.,1.);}
`;
const PANO_SAMPLE = `
uniform sampler2D uPano;
vec2 panoUV(vec3 d){float el=max(asin(clamp(d.y,-1.,1.)),0.)/(PI*.5);return vec2(atan(d.z,d.x)/(2.*PI)+.5,sqrt(el));}
vec3 sky(vec3 d,float lod){return textureLod(uPano,panoUV(d),lod).rgb;}
`;
const NOISE = `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
`;
const VS_FULL = `#version 300 es
out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

// ---------- startup bakes ----------
const FS_NOISETEX = GL_HEAD + NOISE + `
in vec2 uv;out vec4 o;
float pn(vec2 p,float per){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define H(a) h12(mod(i+a,per)+per*1.7)
 return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1,1)),f.x),f.y);}
float pf(vec2 p,float per){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*pn(p*per,per);per*=2.;a*=.5;}return s;}
vec2 wor(vec2 p,float per){p*=per;vec2 i=floor(p),f=fract(p);float a=9.,b=9.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec2 q=g+h22(mod(i+g,per)+per)-f;float d=length(q);if(d<a){b=a;a=d;}else b=min(b,d);}
 return vec2(a,b);}
void main(){
 vec2 w=uv+.035*(vec2(pf(uv,5.),pf(uv+.37,5.))-.5)+.012*(vec2(pf(uv+.1,20.),pf(uv+.7,20.))-.5);
 vec2 a=wor(w,7.),b=wor(w,17.),c=wor(w,41.);
 float lace=(1.-smoothstep(0.,.42,a.y-a.x))*.5+(1.-smoothstep(0.,.45,b.y-b.x))*.32+(1.-smoothstep(0.,.5,c.y-c.x))*.18;
 float f=pf(uv,6.);
 float foam=clamp(lace*.62+smoothstep(.25,.75,pf(uv+.21,9.))*.42,0.,1.);
 float puff=clamp(1.-b.x*.8-a.x*.35+(pf(uv,24.)-.5)*.6,0.,1.);
 o=vec4(foam,f,puff,pf(uv+.5,32.));}`;

const FS_WAVETEX = GL_HEAD + NOISE + `
in vec2 uv;out vec4 o;
void main(){ // tileable wind-chop slopes: integer wave vectors, sharpened crests
 vec2 g=vec2(0);float h=0.;
 for(int i=0;i<56;i++){float fi=float(i);
  float k=2.+pow(fi/55.,1.6)*44.;float a=(h12(vec2(fi,3.))-.5)*2.6+1.57;
  vec2 K=floor(vec2(cos(a),sin(a))*k+.5);float L=max(length(K),1.);
  float ph=dot(K,uv)*2.*PI+h12(vec2(fi,9.))*6.28;float A=1./pow(L,1.22);
  float e=exp(sin(ph)-1.);h+=A*e;g+=A*e*cos(ph)*K;}
 o=vec4(g*.085+.5,h*.35,1.);}`;

const FS_PANO = GL_HEAD + NOISE + `
in vec2 uv;out vec4 o;
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+vec3(7.1,3.3,1.7);a*=.5;}return s;}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
vec3 base(vec3 d){float y=max(d.y,0.),m=max(dot(d,SUN),0.);
 vec3 c=mix(vec3(.50,.68,.86),vec3(.045,.165,.46),1.-exp(-y*3.6));
 c=mix(c,vec3(.93,.84,.70),exp(-y*13.)*(.35+.5*pow(m,3.)));
 c+=vec3(1.,.78,.5)*(pow(m,7.)*.32+pow(m,60.)*.55+pow(m,700.)*2.);return c;}
const float CB=850.,CT=2700.;
float dens(vec3 p,bool hi){float h=(p.y-CB)/(CT-CB);if(h<0.||h>1.)return 0.;
 vec2 q=p.xz*.00034+vec2(4.3,1.9);
 float cov=n2(q)*.62+n2(q*2.3+5.)*.38;
 float top=smoothstep(.50,.80,cov);if(top<=.01)return 0.;
 float d=top*1.25-h*1.02-.05;d*=smoothstep(0.,.05,h);if(d<=-.0)return 0.;
 float e=fbm3(p*.0021);d-=(1.-e)*.62;
 if(hi)d-=n3(p*.026)*.10+n3(p*.061)*.05;
 return clamp(d*6.,0.,1.);}
vec4 clouds(vec3 rd){
 if(rd.y<.012)return vec4(0,0,0,1);
 float t0=CB/rd.y,t1=min(CT/rd.y,t0+16000.);if(t0>46000.)return vec4(0,0,0,1);
 float n=110.,dt=(t1-t0)/n,t=t0+dt*h12(gl_FragCoord.xy),T=1.;vec3 c=vec3(0);
 float mu=dot(rd,SUN),ph=.75+1.5*pow(max(mu,0.),5.);
 for(float i=0.;i<n;i++){vec3 p=rd*t;float d=dens(p,true);
  if(d>.01){float s=0.,l=40.;for(int j=0;j<6;j++){s+=dens(p+SUN*l,false)*l*.65;l*=1.65;}
   float h=(p.y-CB)/(CT-CB);
   float dir=exp(-s*.012)*.8+exp(-s*.0022)*.28;float pw=1.-exp(-d*3.);
   vec3 L=SUNC*2.0*dir*ph*mix(.55,1.,pw)+mix(vec3(.30,.38,.50),vec3(.55,.68,.86),sat(h*1.6))*.62;
   L=mix(L,base(rd)*1.02,1.-exp(-t*.000032));
   float a=1.-exp(-d*dt*.021);c+=T*a*L;T*=1.-a;if(T<.01)break;}
  t+=dt;}
 return vec4(c,T);}
// ---- fluted volcanic cliffs along the shore (+z) ----
float land(vec2 p){
 float shore=950.+160.*sin(p.x*.0011+.6)+70.*sin(p.x*.0037);
 float in_=p.y-shore;
 float big=smoothstep(500.,1500.,p.x)*(1.-smoothstep(3300.,5200.,p.x))+1.05*smoothstep(-300.,-1100.,p.x)*(1.-smoothstep(-2300.,-4200.,p.x));
 big=max(big,.30+.12*sin(p.x*.0021));
 float h=in_*.018;
 float m=smoothstep(60.,900.,in_);
 vec2 q=p*vec2(.0021,.0012);q+=.25*vec2(n2(q*2.),n2(q*2.+9.));
 float r=0.,a=.55;vec2 z=q;for(int i=0;i<6;i++){float n=1.-abs(n2(z)*2.-1.);r+=a*n*n;z=mat2(1.6,1.1,-1.1,1.6)*z+1.7;a*=.5;}
 float fl=abs(fract(p.x*.0068+n2(p*.004)*1.4)*2.-1.);
 h+=m*big*(150.+640.*r-95.*fl*(1.-m*.6));
 // sea stack island out to sea
 vec2 s=p-vec2(5200.,-1700.);h=max(h,(250.+190.*fbm2(p*.006))*exp(-dot(s,s)/(330.*330.))-55.);
 return h;}
vec3 ln(vec2 p,float e){return normalize(vec3(land(p-vec2(e,0))-land(p+vec2(e,0)),2.*e,land(p-vec2(0,e))-land(p+vec2(0,e))));}
void main(){
 float el=uv.y*uv.y*PI*.5,az=(uv.x-.5)*2.*PI;vec3 rd=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
 vec3 b=base(rd),c=b;
 float ci=fbm2(rd.xz/(rd.y+.14)*vec2(1.1,3.2)+2.);c=mix(c,vec3(1.,.96,.9)*(.95+.8*pow(max(dot(rd,SUN),0.),6.)),smoothstep(.50,.82,ci)*.42*smoothstep(.03,.25,rd.y));
 vec4 cl=clouds(rd);c=c*cl.a+cl.rgb;
 if(rd.y<.62){vec3 ro=vec3(0,5,0);float t=300.;bool hit=false;float pt=t;
  for(int i=0;i<330;i++){vec3 p=ro+rd*t;float d=p.y-land(p.xz);if(d<0.){hit=true;break;}pt=t;t+=max(d*.30,2.5+t*.0014);if(t>9000.||p.y>900.)break;}
  if(hit){for(int i=0;i<9;i++){float m=(t+pt)*.5;vec3 p=ro+rd*m;if(p.y<land(p.xz))t=m;else pt=m;}
   vec3 p=ro+rd*t;vec3 n=ln(p.xz,3.+t*.0012),n1=ln(p.xz,38.);
   float sh=1.;float s=12.;for(int i=0;i<34;i++){vec3 q=p+SUN*s;float d=q.y-land(q.xz);sh=min(sh,.5+d/(s*.07));if(sh<0.)break;s+=max(10.,d*.6);}sh=sat(sh);
   float veg=smoothstep(.42,.70,n1.y+.25*(fbm2(p.xz*.02)-.5));
   float tr=n2(p.xz*.11)*.6+n2(p.xz*.27)*.4;
   vec3 rock=mix(vec3(.085,.075,.055),vec3(.17,.13,.085),fbm2(vec2(p.x*.03,p.y*.05)));
   vec3 green=mix(vec3(.045,.095,.018),vec3(.15,.215,.035),tr);
   green=mix(green,vec3(.20,.20,.06),smoothstep(.45,.75,fbm2(p.xz*.0045))*.6);
   vec3 alb=mix(rock,green,max(veg,.42));
   alb=mix(vec3(.62,.52,.37),alb,smoothstep(2.,5.5,p.y+2.*n2(p.xz*.05)));
   float ao=.45+.55*sat(dot(n,n1));
   vec3 L=alb*(SUNC*3.6*sat(dot(n,SUN))*sh+vec3(.36,.50,.70)*(.55+.45*n.y)*ao);
   c=mix(L,mix(b,vec3(.62,.74,.86),.45),1.-exp(-pow(t*.000115,1.15)));}
  // shorebreak line
  if(rd.z>.02){float x=950./rd.z*rd.x;float hh=.0045+.0030*n2(vec2(az*160.,1.))+.0012*n2(vec2(az*700.,3.));hh*=smoothstep(.0,.35,rd.z);
   c=mix(c,vec3(.93,.93,.90)*(.8+.25*n2(vec2(az*900.,el*4000.))),1.-smoothstep(hh*.7,hh,el));}
 }
 o=vec4(max(c,0.),1.);}`;

// ---------- the wave ----------
const SURF = `
uniform float uXb,uHm,uT,uO; // break x (render space), max height, time, origin offset
struct S{vec3 p;float q;float d;float H;float tau;float col;};
float chop(vec2 p){return .30*sin(p.x*.071+p.y*.10+uT*.8)+.22*sin(p.x*-.11+p.y*.16+uT*1.1)+.12*sin(p.x*.21+p.y*.27+uT*1.7);}
S surf(float x,float seg,float u){
 S s;float X=x+uO,d=uXb-x;s.d=d;
 float a=max(-d,0.);
 float H=uHm*mix(.34,1.,exp(-a*a/28900.))*(1.+.05*sin(X*.021)+.035*sin(X*.053+1.3));
 float e=smoothstep(-6.5*uHm,.3*uHm,d);
 float tau=clamp(d/(1.7*uHm),0.,1.);tau=max(tau,.015);
 float col=smoothstep(4.5*uHm,8.*uHm,d);
 float th=.085*H*smoothstep(.015,.3,tau),W=H*mix(2.4,1.25,e),R=1.15*H;
 float bh=H*mix(.55,.3,smoothstep(100.,500.,d));
 float z,y,q,k,bz,by;
 if(seg<.5){float b=14.*u+3600.*u*u*u*u;z=-b;float w=b/(1.6*H);y=H/(1.+w*w);
  float far=smoothstep(30.,120.,b);
  y+=far*(chop(vec2(X,z))*1.6+4.5*exp(-pow((b-190.-22.*sin(X*.006))/34.,2.))+4.*exp(-pow((b-420.-30.*sin(X*.004+1.))/45.,2.))+3.5*exp(-pow((b-760.)/60.,2.)));
  q=-b;bz=z;by=y*bh/H;}
 else if(seg<2.5){float w=u*tau*(1.+.05*sin(X*.9+uT)+.04*sin(X*2.3));float D=.97*H;z=R*w;y=H-D*w*w;
  if(seg>1.5){vec2 n=normalize(vec2(-2.*D*w,-R));float tk=th*sqrt(max(1.-u,0.));z+=n.x*tk;y+=n.y*tk;}
  q=-w*1.55*H;k=seg<1.5?u*.3:.6-u*.3;bz=1.3*H*sin(k*PI*.5);by=bh*cos(k*PI*.5);}
 else{float r=u;float f=min(r,1.)*PI*.5;
  float z0=W*r,y0=H*(.5+.5*cos(min(r,1.)*PI));
  float z1=r<1.?W*(1.-cos(f))-.16*H*sin(2.*f)*e*e:W*r,y1=(H-th)*(1.-sin(f));
  z=mix(z0,z1,e);y=mix(y0,y1,e);
  y+=smoothstep(1.2,2.6,r)*chop(vec2(X,z));
  k=.6+.4*min(r,1.);bz=1.3*H*sin(k*PI*.5)+max(r-1.,0.)*W;by=bh*cos(k*PI*.5);q=r*1.5*H;}
 s.p=vec3(x,mix(y,by,col),mix(z,bz,col));s.q=q;s.H=H;s.tau=tau;s.col=col;return s;}
`;
const VS_WATER = GL_HEAD + SURF + `
layout(location=0) in vec2 aGrid; // column 0..1 signed, row packed seg+u
layout(location=1) in float aSeg;
uniform mat4 uVP;uniform vec3 uCam;uniform sampler2D uNoise;
out vec3 vP,vN;out vec4 vA;out vec4 vB;
float fx(float a){float s=sign(a);a=abs(a);return uCam.x+s*(80.*a+3600.*a*a*a*a*a);}
vec3 pos(float x,float seg,float u,out S s){s=surf(x,seg,u);
 return s.p;}
void main(){
 S s,s1,s2;float x=fx(aGrid.x),u=aGrid.y;
 vec3 p=pos(x,aSeg,u,s);float eu=aSeg>2.5?.004+u*.002:.004,ex=.12+abs(x-uCam.x)*.004;
 float sg=u>.5&&aSeg<2.5?-1.:1.;
 vec3 pu=pos(x,aSeg,u+eu*sg,s1)-p,px=pos(x+ex,aSeg,u,s2)-p;
 vec3 n=cross(pu*sg,px);
 if(aSeg<1.0)n=-n; else if(aSeg>1.5&&aSeg<2.5)n=-n;
 n=normalize(n+vec3(0,1e-6,0));
 if(aSeg>.5&&aSeg<2.5)n=normalize(mix(vec3(0,1,.15),n,smoothstep(.02,.2,s.tau)));
 // boiling whitewater
 float rough=s.col*(aSeg<.5?exp(u*-14.):1.)*(aSeg>2.5?exp(-max(u-1.,0.)*2.):1.);
 float imp=aSeg>2.5?smoothstep(.95,1.,s.tau)*exp(-pow((p.z-1.12*s.H)/(.22*s.H),2.))*(1.-s.col):0.;
 float nn=textureLod(uNoise,vec2(x+mod(uO,1024.),s.q+uT*3.)/32.,1.).z+.5*textureLod(uNoise,vec2(x+mod(uO,1024.),s.q-uT*4.)/16.,1.).z;
 p+=mix(n,vec3(0,1,0),.4)*(rough*s.H*.24*(nn-.55)+imp*s.H*.16*nn);
 vP=p;vN=n;vA=vec4(s.q,s.d,s.H,s.tau);vB=vec4(aSeg,u,s.col,rough+imp);
 gl_Position=uVP*vec4(p,1.);}`;

const FS_WATER = GL_HEAD + PANO_SAMPLE + `
in vec3 vP,vN;in vec4 vA,vB;out vec4 o;
uniform vec3 uCam,uBoard;uniform float uT,uO,uHm,uBoardA;uniform sampler2D uNoise,uChop;
void main(){
 float q=vA.x,d=vA.y,H=vA.z,tau=vA.w,seg=vB.x,u=vB.y,col=vB.z;
 vec3 V=uCam-vP;float dist=length(V);V/=dist;
 vec3 N=normalize(vN);
 bool A=seg<.5,F=seg>2.5;
 vec2 m=vec2(vP.x+mod(uO,1024.),q+uT*8.); // water runs up the face
 float onFace=F?1.-smoothstep(.75,1.25,u):(A?0.:1.);
 vec2 stretch=vec2(1.,mix(1.,.5,onFace));
 vec2 mm=m*stretch;
 vec2 g=(texture(uChop,mm/32.).xy-.5)*1.1+(texture(uChop,mm.yx/8.+vec2(uT*.03,0)).yx-.5)*.75+(texture(uChop,mm/64.+vec2(uT*.012)).xy-.5)*1.3+(texture(uChop,mm/2.).xy-.5)*.35*exp(-dist*.05);
 g*=mix(1.,.62,onFace);
 g*=mix(.55,1.,exp(-dist*.0016))*(1.-.85*sat(col*2.));
 vec3 Tx=normalize(vec3(1,0,0)-N*N.x),Tz=cross(Tx,N);
 vec3 n=normalize(N-Tx*g.x*.62-Tz*g.y*.62);
 float nv=dot(n,V);if(nv<.02)n=normalize(n+V*(.04-nv));nv=max(dot(n,V),.02);
 float z=max(vP.z,0.);
 // analytic occlusion by the wall itself
 float crest=H*mix(1.,.55,col);
 float ray=vP.y+z*SUN.y/-SUN.z;
 float lit=A?1.:(F?smoothstep(crest*.93,crest*1.12,ray)*smoothstep(.55,1.,u):(seg<1.5?1.:0.));
 float R=1.15*H;
 float curtainZ=R*sqrt(sat((H-vP.y)/(.97*H)));
 float inside=F||seg>1.5?(1.-col)*smoothstep(.35,1.,tau)*(F?1.-smoothstep(curtainZ-1.,curtainZ+1.,vP.z):1.):0.;
 // reflection
 vec3 r=reflect(-V,n);
 float up=max(r.y,.012);r=normalize(vec3(r.x,up,r.z));
 vec3 refl=sky(r,2.+min(dist*.012,3.));
 float hitY=r.z<-.01?vP.y+z*r.y/-r.z:1e3;
 float occ=F?1.-smoothstep(crest*.8,crest*1.05,hitY):0.;
 vec3 wallC=vec3(.006,.085,.115);
 refl=mix(refl,wallC,occ*.92);refl=mix(refl,vec3(.02,.16,.17),inside*.8);
 float fr=.02+.98*pow(1.-nv,5.);fr*=mix(1.,.75,onFace);
 // body colour: upwelling plus sunlight transmitted through the wall
 vec3 deep=mix(vec3(.004,.050,.080),vec3(.005,.125,.150),A?.35:smoothstep(.9,3.,u)*float(F)*.8);
 deep*=mix(1.,.55,inside);
 float hy=clamp(vP.y/max(H,.1),.03,.999);
 float thick=(1.6*H*sqrt(1./hy-1.)*.62+z*.55);if(seg>1.5&&seg<2.5)thick=.08*H*(1.2-u);if(seg>.5&&seg<1.5)thick=.06*H;
 thick*=1.+.55*(texture(uNoise,m*vec2(1.,.35)/64.).y-.5)*2.;
 vec3 tr=exp(-max(thick,.0)*vec3(.62,.098,.118));
 float fw=.45+.85*pow(max(dot(-V,SUN),0.),2.);
 vec3 trans=tr*SUNC*vec3(.55,1.,.95)*fw*(1.-col)*(A?.12:1.)*(.72+.8*g.y+.25*g.x);
 if(A)trans*=exp(-abs(q)*.12);
 vec3 c=deep*(1.+.9*max(g.y,-.6))+max(trans,0.)*.62;
 c+=vec3(.01,.16,.15)*lit*max(0.,.25+dot(n.xz,-SUN.xz)*.8)*.35;
 c=mix(c,refl,sat(fr));
 // sun glitter
 vec3 h=normalize(V+SUN);float rough=mix(.0035,.02,sat(dist/300.));float nh=max(dot(n,h),0.);
 float D=rough/(PI*pow(nh*nh*(rough-1.)+1.,2.));c+=SUNC*min(D*.12,22.)*(.04+.96*pow(1.-max(dot(V,h),0.),5.))*lit*2.2;
 // foam
 float lowf=texture(uNoise,m/vec2(256.,128.)).y;
 float f=.0;
 float impact=smoothstep(1.35*uHm,2.6*uHm,d);
 if(A){f=max(col*exp(q*.018)*1.05,smoothstep(.56,.72,lowf)*.40);f=max(f,smoothstep(0.,2.2*uHm,d)*exp(q*.06)*.62);}
 else if(!F){float w=u*tau;f=smoothstep(.40,1.05,w+.15*tau)*(seg<1.5?1.:.62)+smoothstep(.86,1.,u)*smoothstep(.02,.3,tau)*.55;f+=col;}
 else{f=smoothstep(.50,.72,lowf)*.44*mix(1.,.72,onFace);
  f=max(f,impact*smoothstep(-.12*H,.1*H,vP.z-R*.97)*exp(-max(vP.z-R,0.)/(2.6*H))*1.1);
  f=max(f,impact*(1.-smoothstep(.0,.9,u))*.46);
  f=max(f,(1.-smoothstep(.0,.07,u))*smoothstep(-2.*uHm,0.,d)*.66);
  f=max(f,col*exp(-max(u-1.,0.)*.55)*1.15);}
 f=sat(f);
 vec2 fm=m*vec2(1.,mix(1.,.33,onFace*(1.-col)));
 float ft=texture(uNoise,fm/16.).x*.66+texture(uNoise,fm/4.+.3).x*.34*mix(1.,.0,sat(dist/160.))+.17*sat(dist/160.);
 // collapsed water folds over itself, so its surface coordinate smears: use world space there
 vec2 wm=vec2(vP.x+mod(uO,1024.),vP.z-vP.y*.9+uT*2.);float wk=smoothstep(.02,.25,col);
 ft=mix(ft,texture(uNoise,wm/22.).x*.6+texture(uNoise,wm/6.+.3).x*.4,wk);
 float fa=smoothstep(1.02-f,1.02-f+.30,ft+.10*f)*smoothstep(.02,.2,f);
 float fd=texture(uNoise,fm/4.).z*.5+texture(uNoise,fm/1.5).w*.5;fd=mix(fd,texture(uNoise,wm/9.).z*.6+texture(uNoise,wm/2.7).w*.4,wk);
 vec3 fl=SUNC*(sat(dot(N,SUN)*.65+.45)*max(lit,.0)*1.25+.0)+vec3(.40,.53,.62)*mix(1.,.45,inside)*(.45+.55*N.y*.5+.25);
 if(!A&&!F)fl+=SUNC*vec3(.5,.9,.85)*.45*(1.-col);
 if(F)fl=mix(fl,vec3(.36,.92,.80),.75*onFace*tr.x*(1.-col)); // backlit foam takes the wall's colour
 fl*=.62+.62*fd;
 float bub=smoothstep(.75-f,1.2-f,ft)*.35*f;c=mix(c,vec3(.05,.34,.36)*(.4+.6*max(lit,.4)),bub);
 c=mix(c,fl*.86,fa*.94);
 // contact shadow under the board
 vec3 bd=vP-uBoard;c*=1.-.45*uBoardA*exp(-dot(bd,bd)*1.1);
 // aerial haze
 vec3 hz=sky(normalize(vec3(-V.x,.012,-V.z)),4.);
 c=mix(c,hz,1.-exp(-pow(dist*.00052,1.35)));
 o=vec4(c,1.);}`;

const FS_SKY = GL_HEAD + PANO_SAMPLE + `
in vec2 uv;out vec4 o;uniform mat4 uIVP;uniform vec3 uCam;
void main(){vec4 p=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-uCam);
 vec2 t=panoUV(d);vec3 c=textureLod(uPano,t,0.).rgb;
 float m=max(dot(d,SUN),0.);c+=SUNC*(smoothstep(.99975,.99992,m)*22.+pow(m,1800.)*3.);
 o=vec4(c,1.);}`;

// ---------- wake ribbon ----------
const VS_TRAIL = GL_HEAD + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aU;uniform mat4 uVP;out vec3 v;out vec3 vP;void main(){v=aU;vP=aP;gl_Position=uVP*vec4(aP,1.);gl_Position.z-=.0006*gl_Position.w;}`;
const FS_TRAIL = GL_HEAD + `in vec3 v,vP;out vec4 o;uniform sampler2D uNoise;void main(){
 float e=abs(v.x);float n=texture(uNoise,vec2(v.x*.10+.3,v.y/9.)).x*.6+texture(uNoise,vec2(v.x*.22,v.y/3.)).z*.4;
 float shape=mix(1.-smoothstep(.5,1.,e),smoothstep(.25,.75,e)*(1.-smoothstep(.8,1.,e))+.35*(1.-e),sat(v.z*2.));
 float a=shape*(1.-v.z)*(1.-.45*smoothstep(.05,.3,v.z));a=smoothstep(.66-a*.42,.86-a*.30,n+.06)*sat(a*2.);
 o=vec4(vec3(.70,.86,.86)*a,a)*.85;}`;

// ---------- spray ----------
const VS_PART = GL_HEAD + `
layout(location=0) in vec4 aA; // xyz size
layout(location=1) in vec4 aB; // screen-stretch vel xyz, alpha
layout(location=2) in vec2 aC; // seed, kind
uniform mat4 uVP;uniform vec3 uCam,uR,uU;out vec2 vq;out vec4 vv;out float vD;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 vec2 sv=vec2(dot(aB.xyz,uR),dot(aB.xyz,uU));float L=length(sv);vec2 dir=L>.01?sv/L:vec2(1,0);
 float st=aC.y>.5?1.+min(L*.16,3.5):1.+min(L*.03,.5);
 float an=aC.x*6.28;vec2 r=aC.y>.5||L>3.?dir:vec2(cos(an),sin(an));
 vec2 k=r*c.x*st+vec2(-r.y,r.x)*c.y;
 vec3 p=aA.xyz+(uR*k.x+uU*k.y)*aA.w;vq=c;vv=vec4(aC,aB.w,aA.w);
 gl_Position=uVP*vec4(p,1.);vD=gl_Position.w;}`;
const FS_PART = GL_HEAD + `
in vec2 vq;in vec4 vv;in float vD;out vec4 o;uniform sampler2D uNoise,uDepth;uniform vec2 uRes,uNF;uniform vec3 uFwd;
void main(){float r=dot(vq,vq);if(r>1.)discard;
 float a;vec2 nu=vq*.11+vec2(vv.x*7.3,vv.x*3.7);
 if(vv.y>.5){a=(1.-r)*(1.-r)*1.5*smoothstep(.25,.7,texture(uNoise,vq*.16+vv.x*5.).z+.25);}
 else{float n=texture(uNoise,nu).z*.55+texture(uNoise,nu*2.7).y*.6;a=smoothstep(.32,1.05,n+(1.-r)*.72-.28)*(1.-r);}
 float z=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r*2.-1.;float sd=2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x));
 a*=sat((sd-vD)/(vv.w*.6+.05))*sat((vD-.4)/(vv.y>.5?1.6:4.))*vv.z;
 float s=pow(max(dot(uFwd,SUN),0.),2.);
 vec3 c=mix(vec3(.60,.72,.79),vec3(.98,.95,.88),.45+.3*vq.y+.25*s)*(.88+.45*s);
 o=vec4(c*a,a);}`;

// ---------- surfer: raymarched signed distance field posed by CPU IK ----------
const VS_RIDER = GL_HEAD + `uniform mat4 uVP;uniform vec3 uP,uF,uN,uS;out vec3 vL;
void main(){int i=gl_VertexID;int f=i/6,k=i%6;int q=k==0?0:k==1||k==3?1:k==2||k==5?2:3;if(k==4)q=3;
 vec2 c=vec2(q&1,q>>1)*2.-1.;vec3 p;if(f<2)p=vec3(c,f==0?1:-1);else if(f<4)p=vec3(c.x,f==2?1:-1,c.y);else p=vec3(f==4?1:-1,c);
 p=p*vec3(1.35,1.25,1.25)+vec3(0,.85,0);vL=p;gl_Position=uVP*vec4(uP+uF*p.x+uN*p.y+uS*p.z,1.);}`;
const FS_RIDER = GL_HEAD + PANO_SAMPLE + `
in vec3 vL;out vec4 o;uniform mat4 uVP;uniform vec3 uP,uF,uN,uS,uCam;uniform vec3 J[16];uniform float uShade;
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=sat(dot(pa,ba)/dot(ba,ba));return length(pa-ba*h)-mix(r1,r2,h);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float board(vec3 p){float x=p.x/1.02;float w=.265*pow(max(1.-pow(abs(x+.06*(1.-x*x)),2.5),0.),.62);
 p.y-=.10*smoothstep(.2,1.1,p.x)*p.x+.02*x*x;vec2 q=vec2(abs(p.z)-w,abs(p.y-.035)-.024);
 float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.012;d=max(d,abs(p.x)-1.03);
 float fin=max(max(abs(abs(p.z)-.10)-.006,abs(p.x+.80+p.y*.5)-.06),max(p.y,-p.y-.12));return min(d*.7,fin);}
float mat;
float map(vec3 p){
 float skin=cap(p,J[2],J[0],.062,.040);skin=min(skin,cap(p,J[5],J[3],.062,.040));            // shins
 skin=min(skin,cap(p,J[0]+vec3(0,-.045,.05),J[0]+vec3(0,-.055,-.14),.038,.030));skin=min(skin,cap(p,J[3]+vec3(0,-.045,.05),J[3]+vec3(0,-.055,-.14),.038,.030));
 float sh=smin(cap(p,J[1],J[2],.105,.074),cap(p,J[4],J[5],.105,.074),.05);sh=smin(sh,cap(p,J[1],J[4],.115,.115),.07);  // boardshorts
 float ch=cap(p,J[6],J[7],.112,.142);ch=smin(ch,cap(p,J[8],J[11],.066,.066),.10);
 ch=smin(ch,min(cap(p,J[8],mix(J[8],J[9],.55),.060,.052),cap(p,J[11],mix(J[11],J[12],.55),.060,.052)),.05);           // vest
 float ar=min(cap(p,J[8],J[9],.050,.041),cap(p,J[11],J[12],.050,.041));
 ar=smin(ar,min(cap(p,J[9],J[10],.041,.030),cap(p,J[12],J[13],.041,.030)),.02);
 ar=min(ar,min(cap(p,J[10],J[10]+normalize(J[10]-J[9])*.10,.035,.022),cap(p,J[13],J[13]+normalize(J[13]-J[12])*.10,.035,.022)));
 float hd=smin(cap(p,J[7],J[14],.052,.050),length((p-J[14]-vec3(0,.05,0))*vec3(1.08,.88,1.))-.105,.04);
 vec3 hp=p-J[14]-vec3(0,.085,.030);float hair=length(hp*vec3(1.,1.,.95))-.112+.006*sin(hp.x*90.)*sin(hp.y*70.+hp.z*60.);
 skin=min(skin,min(ar,hd));float b=board(p);
 float r=skin;mat=0.;if(sh<r){r=sh;mat=1.;}if(ch<r){r=ch;mat=2.;}if(hair<r){r=hair;mat=3.;}if(b<r){r=b;mat=4.;}return r;}
void main(){
 vec3 c0=uCam-uP;vec3 ro=vec3(dot(c0,uF),dot(c0,uN),dot(c0,uS)),rd=normalize(vL-ro);
 vec3 lo=vec3(-1.35,-.4,-1.25),hi=vec3(1.35,2.1,1.25);vec3 a=(lo-ro)/rd,b=(hi-ro)/rd;vec3 mn=min(a,b),mx=max(a,b);
 float t=max(max(mn.x,mn.y),max(mn.z,0.)),te=min(mx.x,min(mx.y,mx.z));bool hit=false;float d=0.;
 for(int i=0;i<72;i++){d=map(ro+rd*t);if(d<.0016*max(1.,t*.25)){hit=true;break;}t+=d*.85;if(t>te)break;}
 if(!hit)discard;
 vec3 p=ro+rd*t;map(p);float M=mat;vec2 e=vec2(.004,0);
 vec3 n=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
 vec3 wn=uF*n.x+uN*n.y+uS*n.z,wd=uF*rd.x+uN*rd.y+uS*rd.z,w=uP+uF*p.x+uN*p.y+uS*p.z;
 vec3 sl=vec3(dot(SUN,uF),dot(SUN,uN),dot(SUN,uS));float shd=1.,s=.05;for(int i=0;i<14;i++){float h=map(p+sl*s);shd=min(shd,.4+h*9./s*.35);s+=max(h,.04);if(shd<.02)break;}shd=sat(shd);
 vec3 al=vec3(.42,.215,.125);float gl=.25;
 if(M==1.){al=vec3(.018,.040,.060);if(abs(fract((p.y+p.x*.4)*9.)-.5)<.08)al=vec3(.7,.66,.55);gl=.15;}
 if(M==2.){al=vec3(.95,.17,.035);if(p.y>J[7].y-.02&&p.y<J[7].y+.035)al=vec3(.9,.86,.75);gl=.3;}
 if(M==3.){al=vec3(.10,.050,.020);gl=.3;}
 if(M==4.){al=vec3(.80,.77,.68);float st=abs(p.z);if(st<.012)al=vec3(.12,.07,.04);
  if(p.x>.38&&p.x<.60)al=vec3(.95,.17,.035);if(p.x>.63&&p.x<.67)al=vec3(.02,.12,.16);if(p.x<-.62&&p.y>.04)al=vec3(.03,.05,.06);gl=.9;}
 float sun=mix(.10,1.,uShade)*shd;
 float ao=.55+.45*sat(map(p+n*.12)/.12);
 vec3 c=al*(SUNC*3.4*sat(dot(wn,SUN))*sun+mix(vec3(.06,.20,.24),vec3(.52,.66,.82),wn.y*.5+.5)*ao*.95+vec3(.10,.34,.34)*sat(-wn.z*.7)*.5);
 float fr=pow(1.-sat(dot(-wd,wn)),4.);
 c+=SUNC*fr*sat(dot(SUN,wd)*.8+.5)*(M==4.?.25:.55)*mix(.35,1.,uShade);
 vec3 rr=reflect(wd,wn);c+=sky(normalize(vec3(rr.x,max(rr.y,.02),rr.z)),4.)*(.03+.5*fr)*gl;
 c+=SUNC*pow(max(dot(rr,SUN),0.),60.)*gl*3.*sun;
 vec4 cp=uVP*vec4(w,1.);gl_FragDepth=cp.z/cp.w*.5+.5;o=vec4(c,1.);}`;

// ---------- post ----------
const FS_DOWN = GL_HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uFirst;
void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;vec3 s=min(texture(uTex,uv+k*uPx).rgb,vec3(14.));if(uFirst>.5){float l=max(s.r,max(s.g,s.b));s*=smoothstep(.85,2.4,l);}c+=s;}o=vec4(c*.25,1.);}`;
const FS_UP = GL_HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;
void main(){vec3 c=texture(uTex,uv).rgb*4.;c+=(texture(uTex,uv+vec2(uPx.x,0)).rgb+texture(uTex,uv-vec2(uPx.x,0)).rgb+texture(uTex,uv+vec2(0,uPx.y)).rgb+texture(uTex,uv-vec2(0,uPx.y)).rgb)*2.;
 c+=texture(uTex,uv+uPx).rgb+texture(uTex,uv-uPx).rgb+texture(uTex,uv+vec2(uPx.x,-uPx.y)).rgb+texture(uTex,uv+vec2(-uPx.x,uPx.y)).rgb;o=vec4(c/16.,1.);}`;
const FS_COMP = GL_HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uTex,uBloom;uniform float uBlur,uWet,uT,uFade;uniform vec2 uFocus,uSunS,uRes;uniform float uSunV;
vec3 tm(vec3 x){x*=1.06;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=uv;
 if(uWet>.01){vec2 k=vec2(sin(uv.y*21.+uT*3.),cos(uv.x*17.+uT*2.6));u+=k*.006*uWet;}
 vec2 d=u-uFocus;float e=smoothstep(.16,.85,length(d*vec2(uRes.x/uRes.y,1.)*.75));vec3 c=vec3(0);
 float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
 for(int i=0;i<10;i++)c+=min(texture(uTex,u-d*e*uBlur*(float(i)+j)/10.).rgb,vec3(20.));c/=10.;
 vec3 b=texture(uBloom,u).rgb;c+=b*.16;
 vec2 sd=(uv-uSunS)*vec2(uRes.x/uRes.y,1.);c+=SUNC*uSunV*(.16*exp(-dot(sd,sd)*5.)+.05*exp(-dot(sd,sd)*1.1));
 c=mix(c,vec3(.02,.20,.24)+b*.3,uWet*.72);
 c=tm(c);c=pow(c,vec3(1./2.2));
 float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.10);c=mix(c,c*c*(3.-2.*c),.22);
 c*=1.-.24*smoothstep(.45,1.05,length(uv-.5)*1.25);
 c+=(j-.5)/200.;o=vec4(c*uFade,1.);}`;
const FS_FXAA = GL_HEAD + `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec3 m=texture(uTex,uv).rgb;float a=L(texture(uTex,uv+vec2(-1,-1)*uPx).rgb),b=L(texture(uTex,uv+vec2(1,-1)*uPx).rgb),c=L(texture(uTex,uv+vec2(-1,1)*uPx).rgb),d=L(texture(uTex,uv+uPx).rgb),l=L(m);
 float mn=min(l,min(min(a,b),min(c,d))),mx=max(l,max(max(a,b),max(c,d)));if(mx-mn<.04){o=vec4(m,1.);return;}
 vec2 r=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=1./(min(abs(r.x),abs(r.y))+max((a+b+c+d)*.03,.008));r=clamp(r*k,-8.,8.)*uPx;
 vec3 A=.5*(texture(uTex,uv+r*(-1./6.)).rgb+texture(uTex,uv+r/6.).rgb);vec3 B=A*.5+.25*(texture(uTex,uv-r*.5).rgb+texture(uTex,uv+r*.5).rgb);float lb=L(B);o=vec4(lb<mn||lb>mx?A:B,1.);}`;
