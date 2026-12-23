// Orthographic model units are pixels on the original 1320 square.
// The origin is at the centre, with x right, y down and z towards the viewer.
export const anchors = Object.freeze({
  enhancer: Object.freeze([260, -73, 268.8]),
  mutation: Object.freeze([94, -29, 316.72]),
  promoter: Object.freeze([173, 112, 347.07])
})

const asset = name => new URL(name, import.meta.url)
const identity = [1,0,0, 0,1,0, 0,0,1]
const side = 1320

// Each whorl has a different frame and proportions. The height grids wrap in
// longitude. The last column duplicates the seam so derivatives stay local.
function expand(data) {
  const [u,v,count,n] = new Int32Array(data,0,4)
  const frames = new Float32Array(data,16,count*14)
  const block = u*(v+1)
  const heights = new Uint8Array(data,16+frames.byteLength,block*4)
  const field = new Int8Array(data,heights.byteOffset+heights.length,n*n*2)
  const ao = new Uint8Array(data,field.byteOffset+field.length)
  const stride = 15
  const verts = new Float32Array(stride*(u+1)*(v+1)*count)
  const indices = new Uint32Array(6*u*v*count)
  const half = new Uint32Array(indices.length/4)
  const low = new Uint32Array(indices.length/16)
  function quad(array,index,p,step){
    const row=(u+1)*step
    array[index++]=p; array[index++]=p+step; array[index++]=p+row
    array[index++]=p+step; array[index++]=p+row+step; array[index++]=p+row
    return index
  }
  let h2=0,h4=0
  const bounds = []
  const lon = Array.from({length:u+1}, (_,i) => i*2*Math.PI/u)
  const cos = lon.map(Math.cos), sin = lon.map(Math.sin)
  let a = 0, b = 0
  for (let k=0; k<count; k++) {
    const [tile, colour, cx,cy,cz, xx,xy,xz,yx,yy,yz,zx,zy,zz] = frames.subarray(k*14,k*14+14)
    for (let j=0; j<=v; j++) {
      const r = Math.sin(j*Math.PI/v), ny = Math.cos(j*Math.PI/v)
      for (let i=0; i<=u; i++) {
        const cell = j*u+i%u
        const nx = r*cos[i], nz = r*sin[i]
        const dx = xx*nx+xy*ny+xz*nz
        const dy = yx*nx+yy*ny+yz*nz
        const dz = zx*nx+zy*ny+zz*nz
        const h = 0.5+heights[tile*block+cell]*(0.83/255)
        let x = cx+dx*h, y = cy+dy*h, z = cz+dz*h
        // Smooth contour fit baked from the outline. Move the actual vertices.
        const X = (x+659.5)*n/side, Y = (y+659.5)*n/side
        const base = 2*(Math.floor(Y)*n+Math.floor(X))
        const f = X%1, g = Y%1
        for (let c=0; c<2; c++) {
          const s = base+c, t = s+2*n
          const d = ((1-g)*((1-f)*field[s]+f*field[s+2])+g*((1-f)*field[t]+f*field[t+2]))*.25
          if (c) y+=d
          else x+=d
        }
        if (x*x+y*y+z*z > 580*580 && !(j%3 || i%3)) bounds.push(x,y,z)
        if (j<v && i<u) {
          const p = a/stride
          b=quad(indices,b,p,1)
          if(!(j%2 || i%2))h2=quad(half,h2,p,2)
          if(!(j%4 || i%4))h4=quad(low,h4,p,4)
        }
        verts[a++]=x; verts[a++]=y; verts[a++]=z
        verts[a++]=dx; verts[a++]=dy; verts[a++]=dz
        verts[a++]=xz*cos[i]-xx*sin[i]
        verts[a++]=yz*cos[i]-yx*sin[i]
        verts[a++]=zz*cos[i]-zx*sin[i]
        verts[a++]=i/u; verts[a++]=j/v; verts[a++]=tile
        const cavity=ao[k*block+cell]
        verts[a++]=colour; verts[a++]=(cavity&15)/15; verts[a++]=(cavity>>4)/15
      }
    }
  }
  return {verts, indices, half, low, bounds: new Float32Array(bounds)}
}

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 radial;
layout(location=2) in vec3 tangent;
layout(location=3) in vec3 uv;
layout(location=4) in vec3 material;
uniform mat3 turn;
uniform vec2 scale;
out vec3 local, n, t, st;
out float openness, facing;
flat out int pigment;
void main(){
  vec3 p=turn*position;
  gl_Position=vec4(p.xy*scale, -p.z/1024., 1.);
  local=position;
  n=turn*normalize(radial);
  t=turn*normalize(tangent);
  st=uv;
  pigment=int(material.x);
  openness=material.y;
  facing=material.z;
}`

const fragment = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray relief;
uniform sampler2D colourMap;
uniform mat3 turn;
in vec3 local, n, t, st;
in float openness, facing;
flat in int pigment;
out vec4 colour;

// Ink shadows and a cool, broad highlight. Values are in display space.
vec3 mineral(float l) {
  float l2=l*l, l3=l2*l;
  if (pigment==1) return vec3(l*.96,.005+.265*l2,.014+.31*l2);
  if (pigment==2) return vec3(.012+.077*l3,.74*l,.94*l);
  if (pigment==3) return vec3(.61+.45*l,.39+.49*l,.017+.34*l2);
  return vec3(.006+.209*l3,.003+.106*l+.286*l2,l*1.055);
}
void main() {
  // Narrow the longitudinal footprint near a pole. The map already
  // oversamples those latitudes and an isotropic mip would blur them.
  float z=dot(vec3(turn[0].z,turn[1].z,turn[2].z),local);
  float focus=smoothstep(-255.,200.,z);
  vec2 duv=vec2(max(.02,sin(st.y*3.14159265)),1.)*mix(1.38,.68,focus);
  vec4 q=textureGrad(relief,st,dFdx(st.xy)*duv,dFdy(st.xy)*duv);
  vec2 bump=(q.rb-.5)*2.;
  vec3 N=normalize(n), T=normalize(t-dot(t,N)*N);
  vec3 B=cross(N,T);
  vec3 grain=normalize(T*bump.x+B*bump.y+N*sqrt(max(.025,1.-dot(bump,bump))));
  vec3 key=normalize(vec3(-.44,-.86,.34));
  float d=dot(key,grain);
  float soft=dot(key,N);
  float edge=pow(1.-abs(N.z),2.);
  float light=(.48+.214*soft+.238*d+.238*max(0.,d)+.226*edge);
  float env=(.28+.72*openness);
  float lum=clamp(light*(.118+1.34*pow(q.g,1.46))*env,.048,1.58);
  lum-=max(0.,lum-.94)*.31;
  vec3 rock=min(vec3(1),mineral(lum));
  float strand=smoothstep(.55,.95,q.a);
  vec3 yarn=vec3(.048,.15,.44)*env+vec3(.217,.42,.67)*lum;
  vec3 surface=mix(rock,yarn,strand);

  // The fine pigment is attached in object space. Its baked visibility
  // falls off at occlusions, with less projection at grazing angles.
  vec4 front=texture(colourMap,local.xy/1254.+.5,-.62);
  float angle=1.-turn[2].z;
  float weight=smoothstep(.04,.91,facing);
  float anchor=1.-smoothstep(.0,.004+.074*weight,angle);
  float faceZ=dot(turn[2],N);
  float quality=smoothstep(-.05,.51,faceZ);
  float falloff=1.-smoothstep(.003+.13*quality,.189+.19*quality,angle);
  float visible=mix(weight*falloff*(.08+.92*quality),1.,anchor);
  float border=1.-smoothstep(0.,.002,angle);
  visible*=mix(smoothstep(.10,.99,front.a),1.,border);
  vec3 ink=mix(front.rgb,mix(vec3(1.),front.rgb,front.a),border);
  // Where the two lips cross in projection, keep each pigment on its own
  // surface as soon as the contact opens.
  float red=smoothstep(.03,.24,front.r-front.b);
  float gold=smoothstep(.14,.46,front.g-front.b)*red;
  if(pigment==3) visible*=mix(gold,1.,border);
  else if(pigment==1) visible*=1.-(1.-border)*gold;
  else visible*=1.-(1.-border)*red;
  // Retain the contrast of the granulation on partially lit slopes.
  vec3 mixed=mix(surface,ink,visible);
  mixed+=(mixed-mineral(.525))*(.82*visible*(1.-visible));
  colour=vec4(mixed,1.);
}`

function renderer(gl, model, face, material) {
  const resources=[]
  const track = (type,item) => {resources.push(()=>gl['delete'+type](item)); return item}
  function makeProgram(frag) {
    const program=track('Program',gl.createProgram())
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,frag]]) {
      const shader=gl.createShader(kind)
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      gl.attachShader(program,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program)+gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)).join(' '))
    }
    return program
  }
  const main=makeProgram(fragment)
  gl.bindVertexArray(track('VertexArray',gl.createVertexArray()))
  function upload(kind,array) {
    const handle=track('Buffer',gl.createBuffer())
    gl.bindBuffer(kind,handle)
    gl.bufferData(kind,array,gl.STATIC_DRAW)
    return {handle,count:array.length}
  }
  upload(gl.ARRAY_BUFFER,model.verts)
  const detail=[model.indices,model.half,model.low].map(arr=>upload(gl.ELEMENT_ARRAY_BUFFER,arr))
  let offset=0
  ;[3,3,3,3,3].forEach((size,i)=>{
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,60,offset)
    offset+=4*size
  })
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.frontFace(gl.CW)
  gl.clearColor(1,1,1,1)
  gl.useProgram(main)
  const loc=name=>gl.getUniformLocation(main,name)
  const rotation=loc('turn'), size=loc('scale')
  function bind(unit,name,kind,filter) {
    gl.activeTexture(gl.TEXTURE0+unit)
    const tex=track('Texture',gl.createTexture())
    gl.bindTexture(kind,tex)
    gl.texParameteri(kind,gl.TEXTURE_WRAP_S,kind===gl.TEXTURE_2D?gl.CLAMP_TO_EDGE:gl.REPEAT)
    gl.texParameteri(kind,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(kind,gl.TEXTURE_MIN_FILTER,filter)
    gl.texParameteri(kind,gl.TEXTURE_MAG_FILTER,filter===gl.NEAREST?filter:gl.LINEAR)
    gl.uniform1i(loc(name),unit)
    return tex
  }
  const tex=gl.TEXTURE_2D, array=gl.TEXTURE_2D_ARRAY
  bind(0,'colourMap',tex,gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(tex,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,face)
  gl.generateMipmap(tex)
  bind(1,'relief',array,gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage3D(array,0,gl.RGBA8,material.width,material.height/4,4,0,gl.RGBA,gl.UNSIGNED_BYTE,material)
  gl.generateMipmap(array)

  return {
    draw(turn,sx,sy,level){
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix3fv(rotation,false,turn)
      gl.uniform2f(size,sx,-sy)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,detail[level].handle)
      gl.drawElements(gl.TRIANGLES,detail[level].count,gl.UNSIGNED_INT,0)
    },
    free(){ for (const dispose of resources.reverse()) dispose() }
  }
}

// Left-multiply by the rotation from one drag sample. This allows continued
// vertical turns through either pole, with no yaw or pitch limits.
function rotate(m,x,y){
  const angle=Math.hypot(x,y)
  if(!angle)return m
  const u=-y/angle,v=x/angle,c=Math.cos(angle),s=Math.sin(angle)
  const out=[]
  for(let i=0;i<9;i+=3) {
    const a=m[i], b=m[i+1], z=m[i+2]
    const f=(u*a+v*b)*(1-c)
    out.push(c*a+s*v*z+f*u,c*b-s*u*z+f*v,c*z+s*(u*b-v*a))
  }
  return out
}

// Ease a rotation matrix a step towards the front view, keeping it a rotation.
function toward(m,k){
  const a=m.map((v,i)=>v+((i%4===0?1:0)-v)*k)
  let [x0,y0,z0,x1,y1,z1]=a
  let n=Math.hypot(x0,y0,z0)
  if(n<1e-3)return rotate(m,.08,.03)
  x0/=n;y0/=n;z0/=n
  const d=x0*x1+y0*y1+z0*z1
  x1-=d*x0;y1-=d*y0;z1-=d*z0
  n=Math.hypot(x1,y1,z1)
  if(n<1e-3)return rotate(m,.08,.03)
  x1/=n;y1/=n;z1/=n
  return [x0,y0,z0,x1,y1,z1,y0*z1-z0*y1,z0*x1-x0*z1,x0*y1-y0*x1]
}

// options.home: after a drag, ease back to the front view (options.homeDelay ms later).
export function init(canvasOrContainer, options = {}) {
  const owns = !(canvasOrContainer instanceof HTMLCanvasElement)
  const canvas = owns ? document.createElement('canvas') : canvasOrContainer
  if (owns) {
    canvas.style.cssText='display:block;width:100%;height:100%;aspect-ratio:1'
    canvasOrContainer.appendChild(canvas)
  }
  const original = ['style','tabindex','aria-label','role','width','height'].map(k=>[k,canvas.getAttribute(k)])
  if (!owns) {
    // When the intrinsic bitmap is the only source of size, pin the initial
    // CSS size before multiplying the backing store by devicePixelRatio.
    const {clientWidth:w,clientHeight:h}=canvas
    const [oldW,oldH]=[canvas.width,canvas.height]
    canvas.width=oldW+1
    canvas.height=oldH+1
    if(w && canvas.clientWidth!==w)canvas.style.width=w+'px'
    if(h && canvas.clientHeight!==h)canvas.style.height=h+'px'
    canvas.width=oldW
    canvas.height=oldH
  }
  const stop = new AbortController()
  const {signal} = stop
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const listeners=new Set()
  let engine, bounds, pointer, request, lost=false, still=false
  let m=identity, width=0, height=0, fit=1/side
  let vx=0,vy=0,last=0,previous=0
  let homing=false, homeTimer
  const queueHome=()=>{ if(!options.home)return; clearTimeout(homeTimer); homeTimer=setTimeout(()=>{ if(!pointer){homing=true; schedule()} }, options.homeDelay ?? 900) }
  canvas.style.touchAction='none'
  canvas.style.cursor='grab'
  canvas.tabIndex=0
  canvas.setAttribute('role','img')
  canvas.setAttribute('aria-label','Folded chromatin. A yellow mutation sits on the red enhancer near the teal promoter. Drag or use arrow keys to turn. Double-click or press Home to reset.')

  function project(point) {
    const [x,y,z]=typeof point==='string'?anchors[point]:point
    return {
      x:width*.5+fit*(m[0]*x+m[3]*y+m[6]*z),
      y:height*.5+fit*(m[1]*x+m[4]*y+m[7]*z),
      z:m[2]*x+m[5]*y+m[8]*z
    }
  }
  function draw(detail=0){
    if(!engine || !width || !height || lost)return
    // Allow room for the bottom lobe when it turns towards a corner.
    let extent=617
    for(let i=0;i<bounds.length;i+=3){
      const x=bounds[i],y=bounds[i+1],z=bounds[i+2]
      extent=Math.max(extent,Math.abs(m[0]*x+m[3]*y+m[6]*z),Math.abs(m[1]*x+m[4]*y+m[7]*z))
    }
    fit=Math.min(width,height)/(side+Math.max(0,extent-617)*1.95)
    engine.draw(m,2*fit/width,2*fit/height,detail)
    for(const fn of listeners)fn(project)
  }
  function resolution(limit){
    const ratio=Math.min(devicePixelRatio||1,2,limit/Math.max(1,width,height))
    const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio))
    if (canvas.width!==w)canvas.width=w
    if (canvas.height!==h)canvas.height=h
  }
  function resize(){
    width=canvas.clientWidth
    height=canvas.clientHeight
    if(still)canvas.style.backgroundSize=(Math.min(width,height)*.95)+'px auto'
    resolution(1720)
    draw()
  }
  let frame=0, slow=0, level=0, settle
  // Keep the high-resolution silhouette while still. During a turn use
  // progressively lighter index buffers only if frames miss their deadline.
  function present(now){
    const elapsed=now-frame
    frame=now
    clearTimeout(settle)
    const speed=Math.hypot(vx,vy)
    const moving=pointer || (speed>.000014 && !reduced.matches)
    if(moving && elapsed<450 && elapsed>24) slow+=elapsed>85?4:elapsed>40?2:1
    else slow=0
    if(slow>=4 && level<2){level++; slow=0}
    const detail=moving ? (speed<.00028 ? Math.min(level,1) : level) : 0
    resolution(detail===2 ? 496 : detail===1 ? 1080 : 1720)
    draw(detail)
    if(pointer && detail)settle=setTimeout(()=>{resolution(1720);draw()},105)
  }
  function tick(now){
    request=null
    if(!pointer && !reduced.matches && Math.hypot(vx,vy)>.000014) {
      const dt=Math.max(0,Math.min(50,now-previous))
      const decay=Math.exp(-dt/215)
      m=rotate(m,vx*215*(1-decay),vy*215*(1-decay))
      vx*=decay; vy*=decay; previous=now
      schedule()
    }
    if(homing && !pointer) {
      vx=vy=0
      m=toward(m,.07)
      if(m[0]+m[4]+m[8]>2.99995){ m=identity; homing=false } else schedule()
    }
    present(now)
  }
  function schedule(){ if(!request) request=requestAnimationFrame(tick) }
  function setView(yaw=0,pitch=0){
    vx=vy=0
    m=rotate(rotate(identity,yaw,0),0,pitch)
    schedule()
  }
  const on=(event,listener)=>canvas.addEventListener(event,listener,{signal})
  on('pointerdown', e=>{
    if(!e.isPrimary || e.button!==0 || pointer || still)return
    canvas.setPointerCapture(e.pointerId)
    pointer=e
    canvas.style.cursor='grabbing'
    vx=vy=0
    homing=false; clearTimeout(homeTimer)
    last=e.timeStamp
  })
  on('pointermove', e=>{
    if(!pointer || e.pointerId!==pointer.pointerId)return
    const rate=3.7/Math.max(1,Math.min(width,height))
    const x=(e.clientX-pointer.clientX)*rate, y=(e.clientY-pointer.clientY)*rate
    const dt=Math.max(5,e.timeStamp-last)
    const a=1-Math.exp(-dt/39)
    vx+=(Math.min(.0033,Math.max(-.0033,x/dt))-vx)*a
    vy+=(Math.min(.0033,Math.max(-.0033,y/dt))-vy)*a
    m=rotate(m,x,y)
    pointer=e
    last=e.timeStamp
    schedule()
  })
  function release(e) {
    if(!pointer || e.pointerId!==pointer.pointerId)return
    if(e.timeStamp-last>85 || e.type!=='pointerup')vx=vy=0
    previous=performance.now()
    pointer=null
    canvas.style.cursor='grab'
    schedule()
    queueHome()
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,release)
  on('dblclick',()=>setView())
  on('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='Home'||e.key==='Enter'){e.preventDefault();setView();return}
    const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if(!dir)return
    e.preventDefault()
    vx=vy=0
    m=rotate(m,dir[0]*Math.PI/18,dir[1]*Math.PI/18)
    schedule()
    queueHome()
  })
  const observer=new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('resize',resize,{signal})
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,depth:true,stencil:false})
  async function get(name){
    const res=await fetch(asset(name),{signal})
    if(!res.ok)throw new Error('Could not load '+name)
    return res
  }
  async function bitmap(name){
    const data=await (await get(name)).blob()
    return createImageBitmap(data,{premultiplyAlpha:'none',colorSpaceConversion:'none'})
  }
  async function load(){
    if(!gl)throw new Error('WebGL 2 is unavailable')
    const [data,face,material]=await Promise.all([
      get('fold.bin').then(res=>new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
      bitmap('face.webp'),bitmap('velvet.webp')
    ])
    try {
      if(signal.aborted || lost)return
      const model=expand(data)
      bounds=model.bounds
      engine=renderer(gl,model,face,material)
      resize()
    } finally { face.close(); material.close() }
  }
  function fallback(error){
    if(signal.aborted)return
    still=true
    canvas.style.background='center no-repeat url("'+asset('face.webp')+'")'
    resize()
    canvas.style.cursor='default'
    canvas.style.touchAction='auto'
    canvas.removeAttribute('tabindex')
    canvas.setAttribute('aria-label','Folded chromatin with a yellow mutation on the red enhancer near the teal promoter.')
    throw error
  }
  on('webglcontextlost',e=>{ e.preventDefault(); lost=true; engine=null })
  on('webglcontextrestored',()=>{ lost=false; load().catch(fallback) })
  return {
    canvas, anchors, project, ready:load().catch(fallback), setView,
    reset:()=>setView(),
    home(){ if(!pointer){ clearTimeout(homeTimer); homing=true; schedule() } },
    isFront:()=>m[0]+m[4]+m[8]>2.99995,
    onChange(fn){ listeners.add(fn); return ()=>listeners.delete(fn) },
    dispose(){
      stop.abort()
      observer.disconnect()
      cancelAnimationFrame(request)
      clearTimeout(settle)
      clearTimeout(homeTimer)
      listeners.clear()
      engine?.free()
      engine=null
      bounds=null
      if(owns)canvas.remove()
      else for(const [key,value] of original) {
        if(value===null)canvas.removeAttribute(key)
        else canvas.setAttribute(key,value)
      }
    }
  }
}
