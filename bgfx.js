/* The halo behind the horizontal timeline (?nobg turns it off).
   One still (media/bg-still.jpg) hung far behind the wall of records, on a plane the timeline's own camera sees in
   perspective from the void lines' vanishing point: panning slides it slower than the records and zooming grows it
   less, so the wall stands in front of real depth. The picture is a light behind the wall: it only shows where it
   leaks round the stacks of records, in a glow measured in the wall's own units, so it hugs each year's stack at any
   zoom. A little of it also reaches toward the pointer.
   Cheap on purpose: drawn at 40% of the screen's size, and only while the camera or the pointer moves; at rest
   nothing is drawn at all. */
(function(){
const VS='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res,u_css,u_m,u_cam,u_vp;uniform float u_z,u_k,u_n;uniform sampler2D u_tex;
uniform vec3 u_cols[32];
const float DEP=5200.,PIC=15000.;
vec2 toW(vec2 p){return (p-u_css*.5)/u_z+u_cam;}
/* distance (world units) from w to the nearest year's stack; each stack rises from y = 0 */
float wallDist(vec2 w){
  float d=1e6;
  for(int i=0;i<32;i++){
    if(float(i)>=u_n)break;
    vec3 c=u_cols[i];if(c.z<=0.)continue;
    vec2 e=abs(w-vec2(c.x+c.y*.5,-c.z*.5))-vec2(c.y*.5,c.z*.5);
    d=min(d,length(max(e,0.))+min(max(e.x,e.y),0.));
  }
  return d;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,u_res.y-gl_FragCoord.y)/u_k;
  vec2 V=u_vp+(u_m-u_css*.5)*.05;
  float D=u_css.y*1.15/u_z,f=D/(D+DEP);
  vec2 uv=toW(V+(p-V)/f)/PIC+vec2(.25,.57);
  float d=max(wallDist(toW(p)),0.);
  float g=exp(-d/300.)*.9+exp(-d/80.)*.6;
  vec2 pm=(p-u_m)/u_css.y;g+=.35*exp(-dot(pm,pm)*14.);
  gl_FragColor=vec4(texture2D(u_tex,uv,.4).rgb*g*1.6,1.);
}`;
window.BGFX=function(cv,onready){
  const gl=cv.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)return null;
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  const U={};['u_res','u_css','u_m','u_cam','u_vp','u_z','u_k','u_n','u_tex','u_cols'].forEach(k=>U[k]=gl.getUniformLocation(pr,k));
  const tex=gl.createTexture();let ready=false;
  const img=new Image();img.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.MIRRORED_REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    ready=true;key.s='';wake();if(onready)onready()};
  img.src='media/bg-still.jpg';
  const K=.4,REDUCED=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W=0,H=0,run=false,raf=0,last=0;
  const m={x:innerWidth/2,y:innerHeight/2,tx:innerWidth/2,ty:innerHeight/2};
  const v={x:0,y:0,z:1,vx:innerWidth/2,vy:innerHeight*.35},key={s:''};
  const cols=new Float32Array(96);let ncol=0;
  function size(){W=innerWidth;H=innerHeight;cv.width=Math.max(1,Math.round(W*K));cv.height=Math.max(1,Math.round(H*K));gl.viewport(0,0,cv.width,cv.height)}
  function wake(){if(run&&!raf){last=performance.now();raf=requestAnimationFrame(frame)}}
  function frame(now){
    raf=0;if(!run||document.hidden)return;
    const dt=Math.min(.1,(now-last)/1000)||1/60;last=now;
    const e=REDUCED?1:1-Math.pow(.82,dt*60);
    m.x+=(m.tx-m.x)*e;m.y+=(m.ty-m.y)*e;
    const k=[v.x,v.y,v.z,v.vx,v.vy,m.x,m.y,W,H].map(n=>n.toFixed(2)).join();
    if(k!==key.s){key.s=k;draw()}
    /* keep going only while the pointer is still easing; the camera wakes it again when it moves */
    if(Math.abs(m.tx-m.x)+Math.abs(m.ty-m.y)>.3)raf=requestAnimationFrame(frame);
  }
  function draw(){
    if(!ready)return;if(cv.width!==Math.round(W*K))size();
    gl.uniform2f(U.u_res,cv.width,cv.height);gl.uniform2f(U.u_css,W,H);gl.uniform1f(U.u_k,cv.width/W);
    gl.uniform2f(U.u_m,m.x,m.y);gl.uniform2f(U.u_cam,v.x,v.y);gl.uniform2f(U.u_vp,v.vx,v.vy);gl.uniform1f(U.u_z,v.z);
    gl.uniform1f(U.u_n,ncol);gl.uniform3fv(U.u_cols,cols);gl.uniform1i(U.u_tex,0);gl.drawArrays(gl.TRIANGLES,0,3);
  }
  addEventListener('pointermove',e=>{if(!run)return;m.tx=e.clientX;m.ty=e.clientY;wake()},{passive:true});
  addEventListener('resize',()=>{size();key.s='';wake()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){key.s='';wake()}});
  size();
  return{
    run(on){run=on;if(on){key.s='';wake()}},
    /* the timeline's camera: centre (world units), zoom, and the vanishing point (px) */
    view(x,y,z,vx,vy){v.x=x;v.y=y;v.z=z;v.vx=vx;v.vy=vy;wake()},
    /* the wall's outline: one [x, width, height] per year (world units; the stacks rise from y = 0) */
    wall(list){cols.fill(0);ncol=Math.min(32,list.length);for(let i=0;i<ncol;i++)cols.set(list[i],i*3);key.s='';wake()}
  };
};
})();
