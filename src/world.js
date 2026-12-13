import { ART, originals } from 'snowlake:assets'
import * as T from 'three'
import { Water } from 'three/examples/jsm/objects/Water.js'
import { ImprovedNoise } from 'three/examples/jsm/math/ImprovedNoise.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
const $ = (s) => document.querySelector(s),
  V = T.Vector3,
  C = T.Color,
  PI = Math.PI,
  TAU = 2 * PI,
  { cos, sin, pow, sqrt, abs, hypot, atan2, min, max, floor, exp } = Math
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  mix = (a, b, t) => a + (b - a) * t,
  sm = (a, b, x) => {
    let t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
let seed = 4125672
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  R = (a, b) => a + (b - a) * rand(),
  choice = (a) => a[floor(rand() * a.length)]
const noise = new ImprovedNoise(),
  N = (x, z) => noise.noise(x + 17.25, z + 24.25, 11.73)
const mobile = matchMedia('(pointer:coarse)').matches,
  world = new T.Scene(),
  cam = new T.PerspectiveCamera(54, innerWidth / innerHeight, 0.055, 2700)
const canvas = $('#view'),
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
let cap = mobile ? 1.34e6 : 2.75e6
function resize() {
  let w = innerWidth,
    h = innerHeight
  renderer.setPixelRatio(min(devicePixelRatio, Math.sqrt(cap / w / h)))
  renderer.setSize(w, h, false)
  cam.aspect = w / h
  cam.updateProjectionMatrix()
}
resize()
addEventListener('resize', resize)
const sun = new T.DirectionalLight(0xffdda3, 2.04),
  hemi = new T.HemisphereLight(0xd5e7ff, 0x98a6b2, 1.58)
sun.castShadow = true
sun.shadow.mapSize.set(mobile ? 1536 : 3072, mobile ? 1536 : 3072)
Object.assign(sun.shadow.camera, { left: -31, right: 31, bottom: -31, top: 31, near: 1, far: 170 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.019
sun.shadow.bias = -0.000116
world.add(hemi, sun, sun.target)
world.fog = new T.FogExp2(0xc7d4de, 0.0059)
const sunDir = new V(0.77, 0.324, -0.685).normalize()
let time = 0,
  night = 0,
  snowfall = 0.07,
  cloud = 0.15,
  nightGoal = 0,
  weather = 0,
  dt = 0
const tU = { value: 0 },
  nU = { value: 0 },
  cU = { value: 0.15 },
  fogU = { value: world.fog.color },
  sU = { value: sunDir },
  fogD = { value: world.fog.density }
const dawn = { value: 0 }
const common = { dawn, t: tU, night: nU, cloud: cU, sunDir: sU, air: fogU, mist: fogD }
const loader = new T.TextureLoader(),
  textures = {},
  ready = []
let loadedTextures = 0
function tex(k, color = true, wrap = true) {
  if (textures[k]) return textures[k]
  let done, fail
  ready.push(
    new Promise((resolve, reject) => {
      done = resolve
      fail = reject
    }),
  )
  const onLoad = () => {
    loadedTextures++
    $('#loading').textContent =
      loadedTextures === ready.length
        ? '正在点亮湖面'
        : '正在铺开雪湖  ·  ' + Math.round((100 * loadedTextures) / ready.length) + '%'
    done()
  }
  // Keep the original texture object alive for materials that share its source.
  const retry = () =>
    loader.load(
      originals[k] || ART[k],
      (other) => {
        t.image = other.image
        t.needsUpdate = true
        onLoad()
      },
      undefined,
      () => fail(k),
    )
  let t = loader.load(ART[k], onLoad, undefined, retry)
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace
  t.anisotropy = 4
  if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping
  return (textures[k] = t)
}
const group = (parent = world, x = 0, y = 0, z = 0) => {
  let g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const mat = (color, opt = {}) => new T.MeshStandardMaterial({ color, roughness: 0.86, ...opt })
const mesh = (p, g, m, x = 0, y = 0, z = 0, sh = true) => {
  let o = new T.Mesh(g, m)
  p.add(o)
  o.position.set(x, y, z)
  o.castShadow = sh
  o.receiveShadow = sh
  return o
}
const cube = (p, m, w, h, d, x = 0, y = 0, z = 0) => mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z)
const ball = (p, m, w, h, d, x = 0, y = 0, z = 0) => {
  let o = mesh(p, new T.SphereGeometry(1, 18, 12), m, x, y, z)
  o.scale.set(w, h, d)
  return o
}
const tube = (p, m, r0, r1, h, x = 0, y = 0, z = 0, k = 12) =>
  mesh(p, new T.CylinderGeometry(r0, r1, h, k), m, x, y, z)
const pole = (p, m, a, b, r = 0.04, e = r, k = 8) => {
  a = new V(...a)
  b = new V(...b)
  let o = tube(p, m, e, r, a.distanceTo(b), 0, 0, 0, k)
  o.position.copy(a).lerp(b, 0.5)
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), b.sub(a).normalize())
  return o
}
const path = (p, m, pts, r) =>
  mesh(p, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((v) => new V(...v))), 24, r, 7, false), m)
const shader = (uniforms, vs, fs, opt = {}) =>
  new T.ShaderMaterial({ uniforms: { ...common, ...uniforms }, vertexShader: vs, fragmentShader: fs, ...opt })
const wVert = `varying vec3 wp;varying vec2 vUv;
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;vUv=uv;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`
const globals = `uniform float t,night,cloud,mist,dawn;uniform vec3 sunDir,air;varying vec3 wp;varying vec2 vUv;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 ip=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(ip),hash(ip+vec2(1,0)),f.x),mix(hash(ip+vec2(0,1)),hash(ip+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return .53*noise(p)+.26*noise(p*2.08)+.13*noise(p*4.21)+.08*noise(p*8.3);}`
const closeFrag = `
#include <colorspace_fragment>
}`
const skycol = `
vec3 skycolor(vec3 d){
 float u=max(.0,d.y),s=clamp(dot(sunDir,d),0.,1.);
 vec3 sk=mix(vec3(.83,.86,.91),vec3(.135,.313,.50),smoothstep(.04,.83,u));
 sk+=vec3(.39,.22,.05)*pow(s,7.);
 vec2 q=d.xz/(.09+u)*2.4+t*.006;
 float f=fbm(q+fbm(q*2.8)*.72);
 sk=mix(sk,vec3(.97,.91,.84)*(.84+.23*f),smoothstep(.42-cloud*.16,.72,f)*.90);
 sk=mix(sk,vec3(.62,.68,.77)*(f*.4+.73),cloud*.82);
 sk+=vec3(1.,.75,.37)*(pow(s,65.)*.46+pow(s,810.)*1.1+smoothstep(.99975,.99994,s)*4.)*(1.-cloud*.78);
 vec3 dusk=mix(vec3(.115,.152,.229),vec3(.002,.006,.028),smoothstep(.03,.58,u));
 float au=sin(d.x*6.+d.z*4.+noise(d.xz*6.+t*.035)*1.3+t*.11)*.5+.5;
 dusk+=vec3(.015,.177,.145)*exp(-abs(u-.27-.23*au)*13.)*fbm(q*vec2(1.2,13.)+t*.015);
 vec2 st=d.xz/(.4+u)*420.;float k=hash(floor(st));
 dusk+=smoothstep(.996,1.,k)*(1.-smoothstep(.025,.275,length(fract(st)-.5)))*smoothstep(.1,.46,u)*(.65+.35*sin(k*4000.+t*1.6));
 dusk+=vec3(.7,.83,1.)*(pow(s,260.)*.24+smoothstep(.99958,.9997,s)*1.65);
 return mix(sk,dusk,night);
}`
let sky = mesh(
  world,
  new T.SphereGeometry(1980, 48, 24),
  shader(
    {},
    wVert,
    globals +
      skycol +
      `
void main(){gl_FragColor=vec4(skycolor(normalize(wp-cameraPosition)),1.);
` +
      closeFrag,
    { side: T.BackSide, depthWrite: false },
  ),
  0,
  0,
  0,
  false,
)
sky.renderOrder = -5

// Project the alpine backplate onto receding, ridged terrain. The boundary
// varies from one pass through the range to the next to avoid a periodic skyline.
const ridge = [
  [0, 81],
  [8, 76],
  [18, 82],
  [30, 73],
  [43, 72],
  [62, 65],
  [79, 72],
  [102, 68],
  [123, 66],
  [141, 73],
  [166, 82],
  [185, 94],
  [200, 102],
  [216, 103],
  [240, 99],
  [261, 89],
  [273, 94],
  [309, 92],
  [323, 86],
  [340, 81],
  [361, 71],
  [370, 74],
  [381, 74],
  [396, 83],
  [416, 85],
  [431, 79],
  [456, 69],
  [476, 54],
  [490, 57],
  [511, 68],
  [529, 67],
  [549, 61],
  [570, 49],
  [592, 39],
  [602, 31],
  [612, 33],
  [631, 41],
  [657, 44],
  [682, 45],
  [699, 42],
  [714, 37],
  [736, 44],
  [770, 47],
  [783, 43],
  [795, 48],
  [816, 56],
  [843, 63],
]
function skyline(x) {
  let k = 1
  while (k < ridge.length - 1 && x > ridge[k][0]) k++
  let a = ridge[k - 1],
    b = ridge[k]
  return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0])))
}
function mountains() {
  let G = new T.BufferGeometry(),
    xyz = [],
    uv = [],
    ix = [],
    edge = [],
    nx = 1380,
    ny = 73
  for (let i = 0; i <= nx; i++) {
    let a = i / nx
    let theta = a * TAU - 0.794
    let f = a < 0.29 ? a / 0.29 : a < 0.663 ? 1 + (a - 0.29) / 0.373 : 2 + (a - 0.663) / 0.337
    let rx = sin(theta),
      rz = -cos(theta)
    let rim = N(rx * 4, rz * 4),
      seed = N(rx * 1.8, rz * 1.8)
    let fx = (f - floor(f)) * 0.889,
      px = 844 * fx,
      hy = mix(skyline(min(842, px + 750.3)), skyline(px), sm(0.006, 0.103, fx))
    for (let j = 0; j <= ny; j++) {
      let u = j / ny,
        py = mix(266, -82, u)
      let r = 244 + u * 537 + rim * 68 + N(rx * 11 + u * 3, rz * 11) * 31 + N(rx * 32 + u * 7, rz * 32) * 12
      let height =
        (258 - py) * 0.001527 * mix(0.955, 1.22, sm(0.59, -0.42, -rz)) * (1 + rim * 0.059 + seed * 0.063)
      let y = height * r
      xyz.push(rx * r + 4, y, rz * r - 41)
      uv.push(f, 1 - py / 281.4)
      edge.push(py - hy)
      let b = i * (ny + 1) + j,
        c = b + ny + 1
      if (i < nx && j < ny) ix.push(b, c, c + 1, b, c + 1, b + 1)
    }
  }
  G.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  G.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  G.setAttribute('above', new T.Float32BufferAttribute(edge, 1))
  G.setIndex(ix)
  const m = shader(
    { plate: { value: tex('peaks', true, false) } },
    'attribute float above;varying float horizon;' + wVert.replace('vUv=uv;', 'vUv=uv;horizon=above;'),
    globals +
      skycol +
      `
 varying float horizon;
 uniform sampler2D plate;
 void main(){
 vec3 v=normalize(wp-cameraPosition);
 vec2 coord=vec2(fract(vUv.x)*.889,vUv.y);
 vec2 dx=dFdx(vUv)*vec2(.889,1.),dy=dFdy(vUv)*vec2(.889,1.);
 vec3 base=textureGrad(plate,coord,dx,dy).rgb;
 if(coord.x<.109){
 float seam=smoothstep(.006,.103,coord.x);
 vec3 tail=textureGrad(plate,coord+vec2(.889,.0),dx,dy).rgb;
 base=mix(tail,base,seam);
 }
 float gold=max(0.,dot(v,sunDir));
 float line=smoothstep(-1.8,2.,horizon);
 float elevation=clamp(v.y,0.,1.);
 float slide=fbm(wp.xz*.005+vec2(.004*t,.001*t));
 float haze=.009+.045*cloud+.049*pow(1.-elevation,12.);
 vec3 veil=mix(air,vec3(.59,.606,.607),.48*slide);
 float gray=dot(base,vec3(.299,.587,.114));
 vec3 day=mix(base,vec3(gray),.17)*vec3(.707,.782,.902);
 day=mix(day,veil,haze*.77);
 day+=vec3(.081,.041,.015)*pow(gold,57.)*(.38+.62*slide);
 float early=smoothstep(.135,.693,slide)*smoothstep(.016,.088,elevation)*(1.-smoothstep(.23,.354,elevation));
 day*=1.+dawn*vec3(.842,.373,.065)*early;
 day+=vec3(.241,.114,.023)*early*dawn*pow(gold,13.);
 day=mix(day,air,.52*cloud);
 vec3 dark=vec3(.004,.009,.023)+base*vec3(.044,.098,.176)+vec3(.016,.027,.042)*gold;
 vec3 col=mix(day,dark,night);
 if(horizon<5.||vUv.y>.88){
 vec3 skyC=skycolor(v);
 float k=max(smoothstep(.942,1.022,vUv.y),1.-smoothstep(-58.,-18.,horizon));
 col=mix(col,skyC,max(k,(1.-line)*max(night,cloud*.64)));
 }
 gl_FragColor=vec4(col,1.);
 ` +
      closeFrag,
    { side: T.DoubleSide },
  )
  mesh(world, G, m, 0, 0, 0, false)
}
mountains()

const CX = 27,
  CZ = -38
function shore(x, z) {
  const X = x - CX,
    Z = z - CZ
  return (
    (hypot(X / 36, Z / 55) - 1) * 38 +
    1.65 * N(x * 0.054, z * 0.057) +
    0.43 * N(x * 0.23, z * 0.21) +
    0.15 * N(x * 0.61, z * 0.53) +
    Math.sin(z * 0.32 + x * 0.19) * 0.78
  )
}
function ground(x, z) {
  let ca = sm(8.2, 5.6, hypot(x - fireX, z - fireZ))
  let v = shore(x, z),
    m = max(0, v),
    far = sm(11, 98, m),
    n = N(x * 0.036, z * 0.036)
  if (v < 0) return max(v * 0.47, -6)
  let h =
    (0.33 * (1 - exp(-v * 0.64)) +
      0.041 * v +
      0.165 * N(x * 0.155, z * 0.155) +
      0.075 * N(x * 0.72, z * 0.72) +
      0.032 * N(x * 1.8, z * 1.8)) *
    sm(0, 0.96, v)
  h += sm(3, 17, m) * (0.62 + 1.02 * n + 0.38 * N(x * 0.085, z * 0.085))
  h += far * (7 + 15 * N(0.016 * x, 0.016 * z) + 6 * n + 3 * N(0.071 * x, 0.071 * z)) + m * far * 0.098
  h = mix(h, h * 0.57, sm(13, 61, v))
  h += sm(0, 7, v) * 4.3 * exp(-((x + 39) ** 2 + (z + 46) ** 2) / 450)
  let h0 = mix(max(h, min(0.13 * v, 1.85)), 1.75, ca)
  h0 = mix(
    h0,
    0.49 + 0.023 * min(v, 10) + 0.029 * N(0.78 * x, 0.78 * z),
    sm(8, 2, hypot(x - startX, z - startZ)) * sm(1, 3.35, v),
  )
  h0 = mix(h0, 0.924, sm(4.92, 1.64, hypot(x - bellX, z - bellZ)) * sm(0.22, 1.18, v))
  return mix(h0, 0.62, sm(2.34, 1.1, hypot(x - photoX, z - photoZ)))
}
function left(z) {
  let a = -32,
    b = 27
  for (let i = 0; i < 16; i++) {
    let x = (a + b) * 0.5
    if (shore(x, z) > 0) a = x
    else b = x
  }
  return a
}
const startZ = -25.2,
  startX = left(startZ) - 3.78,
  initialYaw = 0.492,
  initialPitch = -0.008,
  initialD = 4.16,
  pierZ = -14,
  pierX = left(pierZ),
  pierY = 0.69,
  fireX = left(1) - 15.39,
  fireZ = 5.8,
  bellX = left(-41) - 4,
  bellZ = -41
const photoX = left(1) - 8.29,
  photoZ = -5.4
const st = new V(startX, 0, startZ)
const obstacles = []

// A small, independent orthographic pass keeps the moving silhouette attached
// to the feet while static landscape shadows remain cached.
const shadowLens = new T.OrthographicCamera(-1.56, 1.56, 1.56, -1.56, 0.1, 24)
shadowLens.layers.set(4)
const footMap = new T.WebGLRenderTarget(mobile ? 128 : 224, mobile ? 128 : 224, { depthBuffer: false })
const footM = { value: new T.Matrix4() },
  footGain = { value: 0 },
  footOrigin = new V()
const silhouetteMat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })
function shadowCast() {
  footGain.value = traveller.visible ? 0.61 * (1 - 0.92 * cloud) * (1 - 0.62 * night) : 0
  if (footGain.value < 0.007) return
  footOrigin.copy(traveller.position)
  footOrigin.y += 0.92
  shadowLens.position.copy(footOrigin).addScaledVector(sunDir, 10)
  shadowLens.lookAt(footOrigin)
  shadowLens.updateMatrixWorld()
  footM.value.multiplyMatrices(shadowLens.projectionMatrix, shadowLens.matrixWorldInverse)
  const refresh = renderer.shadowMap.needsUpdate
  renderer.shadowMap.needsUpdate = false
  world.overrideMaterial = silhouetteMat
  renderer.setRenderTarget(footMap)
  renderer.render(world, shadowLens)
  world.overrideMaterial = null
  renderer.shadowMap.needsUpdate = refresh
}
// Single, adaptive grid. Each edge is shared including the shallow lake margin.
function terrain() {
  const mt = new T.MeshStandardMaterial({ roughness: 0.94, vertexColors: true })
  let snowNormals = tex('snow', false),
    ao = tex('ao', false),
    silt = tex('silt'),
    powder = tex('powder')
  mt.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      footMap: { value: footMap.texture },
      footM,
      footGain,
      snowN: { value: snowNormals },
      aoMap1: { value: ao },
      stoneT: { value: silt },
      powder: { value: powder },
      night: nU,
    })
    s.vertexShader =
      'varying vec3 pos;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npos=position;')
    s.fragmentShader =
      'varying vec3 pos;uniform float night,footGain; uniform mat4 footM;uniform sampler2D footMap,snowN,aoMap1,stoneT,powder;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 vec2 u=pos.xz;
 vec2 rot=mat2(.813,.582,-.582,.813)*u;
 vec2 warp=texture2D(snowN,u*.07).xy-.5;
 float shade=texture2D(aoMap1,u*.142+warp*.04).r*texture2D(aoMap1,rot*.824).r;
 float peb=texture2D(stoneT,u*.117).r;
 vec3 stones=texture2D(stoneT,rot*.451).rgb;
 float wet=smoothstep(.009,.24,pos.y+.45*warp.x+.096*shade-.13*peb);
 float iceY=texture2D(powder,rot*.34+warp*.021).r;
 float gray=texture2D(powder,u*.118).g;
 vec3 snowAlbedo=vec3(.61,.72,.825)*(.36+.78*iceY+.62*gray)*(.23+.8*shade)*(.75+peb*.64);
 float snowLine=smoothstep(.015,.24,pos.y+.205*warp.y+.29*peb-.073-.58*(1.-shade));
 vec3 grit=stones*vec3(.51,.59,.69)*(.42+.91*wet);
 diffuseColor.rgb*=mix(grit,snowAlbedo,snowLine);
 vec3 mask=(footM*vec4(pos,1.)).xyz;
 if(footGain>.0&&max(abs(mask.x),abs(mask.y))<.92&&mask.z<.77&&mask.z>-.29){
  vec2 st=.5+.5*mask.xy;
  float center=texture2D(footMap,st).r;
  float radius=clamp(.007+.028*(mask.z+.105),.006,.038);
  vec2 dir=vec2(radius,0.);
  for(int j=0;j<10;j++){
   center+=texture2D(footMap,st+dir*sqrt((float(j)+1.)*.1)).r;
   dir=mat2(-.73736,.67549,-.67549,-.73736)*dir;
  }
  diffuseColor.rgb*=1.-footGain*center*vec3(.092,.083,.069);
 }
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 vec2 off=texture2D(snowN,pos.xz*.25).xy*2.-1.;
 off+=texture2D(snowN,pos.xz*.972).xy-.5;
 normal=normalize(normal+mat3(viewMatrix)*vec3(off.x,0.,off.y)*.50);
 `,
        )
  }
  let xs = [],
    zs = []
  function grid(g, range) {
    for (let i = 1; i < range.length; i++) {
      let x = range[i - 1][0],
        z = range[i][0],
        n = Math.ceil((z - x) / range[i][1])
      for (let j = 0; j < n; j++) g.push(mix(x, z, j / n))
    }
    g.push(range[range.length - 1][0])
  }
  grid(xs, [[-325], [-40, 2.24], [15, 0.28], [76, 0.52], [345, 2.46]])
  grid(zs, [[-360], [-101, 2.28], [-56, 0.65], [14, 0.296], [276, 2.47]])
  let g = new T.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1),
    p = g.attributes.position,
    colors = []
  for (let i = 0; i < p.count; i++) {
    let x = xs[i % xs.length],
      z = zs[floor(i / xs.length)],
      h = ground(x, z)
    p.setXYZ(i, x, h, z)
    let d = shore(x, z),
      v = 0.82 + 0.21 * N(x * 0.24, z * 0.24) + 0.12 * N(x * 1.71, z * 1.71),
      f = sm(5, 37, d)
    colors.push(v * (1 - f * 0.75), v * (1 - f * 0.72), v * (1 - f * 0.692))
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  let m = mesh(world, g, mt, 0, 0, 0, false)
  m.receiveShadow = true
}
terrain()

const splashes = Array.from({ length: 6 }, () => new V(0, 0, -10))
let water = new Water(new T.PlaneGeometry(91, 123), {
  textureWidth: mobile ? 736 : 1300,
  textureHeight: mobile ? 448 : 780,
  waterNormals: tex('snow', false),
  sunDirection: sunDir,
  fog: true,
})
water.rotation.x = -PI * 0.5
water.position.set(CX, 0, CZ)
world.add(water)
const wm = water.material
Object.assign(wm.uniforms, { ...common, rings: { value: splashes } })

// A tileable spectrum of wind-driven surface slopes, sampled in independent directions.
function slopes() {
  let n = 256,
    m = new Float32Array(n * n * 2),
    rng = 52492
  function rngf() {
    rng = (rng * 16807) % 2147483647
    return rng / 2147483647
  }
  for (let j = 0; j < 84; j++) {
    let q = 3 * pow(24, rngf()),
      a = rngf() * PI,
      d = TAU / n,
      x = Math.round(cos(a) * q),
      z = Math.round(sin(a) * q)
    let phase = rngf() * TAU,
      amp = (0.42 + 0.58 * rngf()) * pow(q, -0.19)
    for (let v = 0; v < n; v++)
      for (let u = 0; u < n; u++) {
        let b = (sin((u * x + v * z) * d + phase) * amp) / q,
          h = (v * n + u) * 2
        m[h] += b * x
        m[h + 1] += b * z
      }
  }
  const b = Uint8Array.from(m, (t) => clamp(128 + 27 * t, 1, 254))
  const r = new T.DataTexture(b, n, n, T.RGFormat)
  r.wrapS = r.wrapT = T.RepeatWrapping
  r.minFilter = T.LinearMipmapLinearFilter
  r.magFilter = T.LinearFilter
  r.generateMipmaps = true
  r.needsUpdate = true
  return r
}
function lakeDepth() {
  let n = 384,
    d = new Uint8Array(n * n)
  for (let i = 0; i < n * n; i++)
    d[i] = clamp(
      shore(CX + (((i % n) + 0.5) / n - 0.5) * 91, CZ + ((floor(i / n) + 0.5) / n - 0.5) * 123) * 22 + 246,
      0,
      255,
    )
  let r = new T.DataTexture(d, n, n, T.RedFormat)
  r.minFilter = r.magFilter = T.LinearFilter
  r.needsUpdate = true
  return r
}
let wake = { value: new T.Vector4() },
  awake = { value: 0 }
Object.assign(wm.uniforms, {
  slopeMap: { value: slopes() },
  depthMap: { value: lakeDepth() },
  floorMap: { value: tex('silt') },
  wake,
  awake,
})
wm.fragmentShader =
  `
uniform sampler2D mirrorSampler,slopeMap,depthMap,floorMap,normalSampler;
uniform vec3 eye,sunDir,air;uniform float t,night,cloud,mist,awake,dawn;uniform vec3 rings[6];uniform vec4 wake;
varying vec4 mirrorCoord,worldPosition;
void main(){
vec2 p=worldPosition.xz;
vec3 D=eye-worldPosition.xyz;
float dist=length(D);D=normalize(D);
float h=clamp((.966-texture2D(depthMap,(p-vec2(27.,-38.))/vec2(91.,123.)+.5).r)*5.45,0.,5.);
vec2 q=mat2(.707,.707,-.707,.707)*p;
vec2 a=texture2D(slopeMap,p*vec2(.058,.102)+t*vec2(-.007,.009)).rg-.502;
vec2 b=texture2D(slopeMap,q*vec2(.197,.229)+t*vec2(.013,-.016)).gr-.502;
vec2 c=texture2D(slopeMap,p*.525-vec2(t*.022,t*.037)).rg-.502;
float gust=smoothstep(-.32,.48,texture2D(slopeMap,.011*p+t*.0015).r-.53);
vec2 wave=(a*.022+b*.029+c*.023)*(.29+gust*1.07)*(1.+cloud*2.25);
float ripple=0.;
for(int i=0;i<6;i++){
float age=t-rings[i].z;
if(age>=0.&&age<5.9){
vec2 d=p-rings[i].xy;
float r=length(d);float m=r-1.84*age;
float e=exp(-m*m*2.2-age*.91)*smoothstep(.0,.087,age);
wave+=normalize(d+.0001)*(sin(m*22.)*.118+cos(m*8.)*.076)*e;
ripple+=pow(max(0.,cos(m*22.)),5.)*e*.69+exp(-r*4.-age*6.);
}}
vec2 dt=p-wake.xy;
vec2 w=vec2(dot(dt,vec2(wake.w,-wake.z)),dot(dt,wake.zw));
float side=abs(w.x), trail=side-.46+.31*w.y;
float wet=awake*smoothstep(-8.,-1.,w.y)*(1.-smoothstep(-1.,.87,w.y));
float w1=wet*exp(-trail*trail*3.7);
wave+=vec2(wake.w,-wake.z)*sign(w.x)*.068*sin(trail*21.-t*2.)*w1;
ripple+=wet*exp(-2.2*abs(side-.4))*(.33+2.*c.r)*.47;
vec3 n=normalize(vec3(wave.x,1.,wave.y));
float nd=clamp(dot(n,D),0.,1.);
float reflFrac=.097+.866*pow(1.-nd,4.52);
vec2 uv=mirrorCoord.xy/mirrorCoord.w;
vec2 distort=wave*vec2(.143,.25)*(1.6+2.0/(.73+.21*dist));
distort*=1.-smoothstep(.34,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
vec2 s=clamp(uv+distort,.002,.998);
vec3 refl=.58*texture2D(mirrorSampler,s).rgb+.21*texture2D(mirrorSampler,s+distort*.12).rgb+.21*texture2D(mirrorSampler,s-distort*.12).rgb;
float day=1.-night;
float sunrise=dawn*(1.-cloud)*day;
float amber=smoothstep(-.028,.135,refl.r-refl.b);
refl=mix(refl,refl*vec3(1.77,1.034,.577),sunrise*amber);
vec3 absorb=exp(-vec3(1.85,1.49,1.32)*h/max(nd,.33));
vec3 mineral=texture2D(floorMap,p*.503+wave*1.8).rgb;
vec3 water=mix(vec3(.019,.042,.053),vec3(.005,.015,.026),smoothstep(0.,3.,h));
vec3 below=(water+mineral*vec3(.41,.56,.48)*absorb)*(1.-.935*night);
vec3 col=mix(below,refl*vec3(.567,.575,.614),reflFrac);
float steam=(1.-exp(-dist*dist*.00039))*(.025+cloud*.16+gust*.047)*(1.-smoothstep(2.,8.,eye.y));
col=mix(col,air,steam);
float gl=max(0.,dot(reflect(-sunDir,n),D));
float twinkle=pow(gl,7800.)*1.36+pow(gl,1160.)*.202+pow(gl,48.)*.046;
col+=vec3(1.,.795,.51)*twinkle*(1.-cloud*.91)*day;
col+=vec3(.069,.023,.004)*sunrise*amber*pow(max(.0,dot(-D.xz,vec2(.34,-.937))),4.);
col+=ripple*vec3(.26,.31,.34)*(.18+.83*day);

float crag=texture2D(floorMap,p*1.9).r;
float grain=texture2D(normalSampler,p*.88).x;
float film=texture2D(floorMap,.29*q+.06*a).g;
float edge=texture2D(slopeMap,p*.024).y;
float frost=(1.-smoothstep(.005,.173,h-.28*crag-.41*film+.165-.11*(grain-.5)-.126*(edge-.39)))*smoothstep(.06,.52,edge+crag*.68);
vec3 crystal=vec3(.38,.47,.58)*(.07+crag*.91+grain*.59)*(.12+day*.88);
col=mix(col,crystal,.66*frost*smoothstep(.26,.60,crag+film*.72+frost*.29+grain*.07));
col+=vec3(.25,.319,.416)*smoothstep(.65,.89,grain+crag*.62)*frost*day;
col=mix(col,air,(1.-exp(-dist*dist*mist*mist*.34)));
gl_FragColor=vec4(col,1.);
` + closeFrag

let iron = mat(0x241e19, { metalness: 0.49, roughness: 0.48 }),
  brass = mat(0xc69961, { metalness: 0.51, roughness: 0.279 }),
  bark = mat(0x998f85, { map: tex('bark'), bumpMap: tex('bark'), bumpScale: 0.034 })
function timber(c, angle = 0) {
  const oak = tex('oak').clone()
  oak.needsUpdate = true
  const grooves = tex('woodgroove', false).clone()
  grooves.needsUpdate = true
  for (const t of [oak, grooves]) {
    t.repeat.set(angle === 2 ? 0.35 : 0.097, angle === 2 ? 0.48 : 1)
    t.offset.set(angle === 2 ? 0 : 0.113, 0)
    t.rotation = angle === 1 ? PI * 0.5 : 0
  }
  const m = mat(c, { map: oak, normalMap: grooves, normalScale: new T.Vector2(0.78, 0.78) })
  return m
}
let wood = timber(0xdbb490),
  cedar = timber(0xffcd96, 1),
  boardMat = timber(0xe8d4bb)
let planks = boardMat,
  rope = mat(0x957953, { bumpMap: tex('bark'), bumpScale: 0.008 })

function batch(g, m, trans, shadow = false) {
  if (!trans.length) return
  let o = new T.InstancedMesh(g, m, trans.length)
  for (let i = 0; i < trans.length; i++) {
    let x = trans[i]
    o.setMatrixAt(i, x[0])
    if (x[1]) o.setColorAt(i, x[1])
  }
  o.castShadow = shadow
  o.receiveShadow = shadow
  world.add(o)
  return o
}
let temp = new T.Object3D()
function add(list, x, y, z, w, h, d, X, Y, Z, c) {
  temp.position.set(x, y, z)
  temp.scale.set(w, h, d)
  temp.rotation.set(X, Y, Z, 'YXZ')
  temp.updateMatrix()
  list.push([temp.matrix.clone(), c])
}
const flatPlant = []
const species = [
  ['treeline', 0.001, 0.002, 0.2605, 0.9975],
  ['treeline', 0.263, 0.002, 0.4365, 0.997],
  ['treeline', 0.438, 0.003, 0.746, 0.998],
  ['treeline', 0.7465, 0.002, 0.9985, 0.998],
  ['brush', 0.015, 0.002, 0.485, 0.497, 1],
  ['brush', 0.529, 0.002, 0.982, 0.498, 1],
  ['brush', 0.003, 0.51, 0.498, 0.998],
  ['brush', 0.505, 0.507, 0.998, 0.993],
]

// A complete crown is built up from radial, curved branch fans in walking range.
// Outside the path, shaded foliage clusters are rendered with a coarser canopy.
function leaves(which, list, cast = false, far = false) {
  if (!list.length) return
  let branch = which === 4 || which === 5,
    conifer = which < 4
  const [key, u0, y0, u1, y1, rot] = species[which],
    map = tex(key, true, false)
  const g = new T.PlaneGeometry(1, 1, branch ? 3 : 1, branch ? 4 : 1)
  let uv = g.attributes.uv,
    p = g.attributes.position,
    st = uv.clone()
  for (let j = 0; j < p.count; j++) {
    let u = uv.getX(j),
      v = uv.getY(j),
      s = u - 0.5
    if (branch) {
      p.setXYZ(
        j,
        s * (0.67 + 0.38 * sin(PI * v)),
        v,
        0.12 * sin(PI * v * 1.19) + 0.24 * s * s + sin(13 * s - 6 * v) * 0.026,
      )
    } else {
      p.setXYZ(j, s, v, 0)
    }
    let x = rot === 1 ? u : rot === -1 ? 1 - v : branch ? v : u,
      y = rot === 1 ? 1 - v : rot === -1 ? u : branch ? 1 - u : 1 - v
    uv.setXY(j, mix(u0, u1, x), 1 - mix(y0, y1, y))
  }
  g.setAttribute('local', st)
  const m = shader(
    { leafMap: { value: map } },
    `
 attribute vec2 local;
 uniform float t;uniform vec3 sunDir;
 varying vec3 wp,shading;varying vec2 vUv,leaf;
 void main(){
 vec4 P=instanceMatrix*vec4(position,1.);
 vec3 center=instanceMatrix[3].xyz;
 leaf=local;vUv=uv;
 #ifdef DISTANT
 vec3 toEye=cameraPosition-center;
 vec3 right=normalize(vec3(toEye.z+.00001,0.,-toEye.x));
 P.xyz=center+right*position.x*length(instanceMatrix[0].xyz)+instanceMatrix[1].xyz*position.y;
 #endif
 vec3 tint=vec3(1.);
 #ifdef USE_INSTANCING_COLOR
 tint=instanceColor;
 #endif
 float f=sin(t*.7+center.x*.721+center.z*.433)*.78+.21*sin(t*.98+center.y);
 #ifdef BRANCH
 P.xz+=.042*local.y*f*vec2(.78,.64);
 float d=dot(normalize(instanceMatrix[1].xyz),sunDir);
 tint*=mix(.44,1.17,local.y)*mix(vec3(.57,.69,.77),vec3(1.28,1.06,.84),clamp(d*.52+.53,0.,1.));
 #elif defined(SHRUB)
 P.xz+=local.y*f*vec2(.010,.011);
 tint*=mix(.53,.85,local.y)*vec3(.61,.716,.93);
 #else
 P.xz+=local.y*local.y*f*length(instanceMatrix[1].xyz)*vec2(.0029,.004);
 tint*=mix(.30,1.19,smoothstep(.0,.85,local.y));
 #endif
 shading=tint;
 wp=P.xyz;gl_Position=projectionMatrix*viewMatrix*P;
 }`,
    globals +
      `
 uniform sampler2D leafMap;
 varying vec3 shading;varying vec2 leaf;
 void main(){
 vec4 stamp=texture2D(leafMap,vUv);
 float dist=length(cameraPosition-wp);
 float cutoff=mix(.44,.259,smoothstep(9.,89.,dist));
 #ifdef SHRUB
 cutoff=.224;
 #endif
 #ifdef SHRUB
 cutoff=.58;
 #endif
 if(stamp.a<cutoff)discard;
 vec3 base=stamp.rgb;
 #ifdef BRANCH
 float needle=abs(base.r-base.g)+abs(base.g-base.b);
 if(stamp.a<.95&&needle<.028&&base.r>.12&&dist<9.)discard;
 base=mix(base,vec3(dot(base,vec3(.26,.61,.13))),.29)*vec3(.74,.85,1.);
 #elif defined(SHRUB)
 float ice=dot(base,vec3(.304,.601,.095));
 if(ice>.45&&stamp.a<.918)discard;
 base*=mix(.82,1.12,smoothstep(.33,.77,ice));
 #else
 base*=.66;
 #endif
 vec3 n=normalize(wp-cameraPosition);
 float against=max(0.,dot(n,sunDir));
 float shadow=smoothstep(.29,.75,noise(wp.xz*.043+wp.y*.022+vec2(t*.003)));
 vec3 c=base*shading*mix(vec3(.72,.836,1.017),vec3(1.31,1.14,1.),shadow*(1.-cloud));
 c+=base*shading*vec3(.67,.473,.269)*pow(against,8.)*smoothstep(1.,10.,wp.y)*(1.-cloud*.82);
 c=mix(c,vec3(.009,.023,.04)+.182*c,cloud*.26);
 c=mix(c,c*vec3(.095,.15,.27)+vec3(.002,.005,.009),night);
 float fogK=mist*(.93+.24*smoothstep(86.,211.,dist));
 float fog=1.-exp(-dist*dist*fogK*fogK);
 vec3 haze=mix(air,vec3(.72,.71,.65),.10*pow(against,4.)*(1.-night));
 c=mix(c,haze,fog);
 gl_FragColor=vec4(c,1.);
 ` +
      closeFrag,
    {
      side: T.DoubleSide,
      defines: { [branch ? 'BRANCH' : conifer ? 'TREE' : 'SHRUB']: 1, ...(far ? { DISTANT: 1 } : {}) },
    },
  )
  let o = batch(g, m, list, cast)
  if (cast)
    o.customDepthMaterial = new T.MeshDepthMaterial({
      map,
      depthPacking: T.RGBADepthPacking,
      alphaTest: branch ? 0.45 : 0.34,
      side: T.DoubleSide,
    })
}
function forest() {
  seed = 92831
  let local = species.map(() => []),
    distant = species.map(() => []),
    trunks = [],
    rocks = [],
    stones = [],
    logs = []
  let count = 0,
    placed = []
  function tree(x, z, h, k, near = false, lean = 0) {
    const y = ground(x, z) - min(0.42, h * 0.047),
      ph = R(0.0, TAU),
      tint = R(0.44, 0.983)
    let w = h * (k === 3 ? R(0.284, 0.487) : R(0.291, 0.473))
    let closer = hypot(x + 9, z + 15) < 33 || distanceToBank(x, z) < 6
    let c = k === 3 ? new C(tint * 0.72, tint * 0.578, tint * 0.613) : new C(tint * 0.78, tint * 0.86, tint)
    if (near || closer) obstacles.push([x, z, 0.14 + 0.0092 * h])
    if (near || closer || h > 10)
      add(trunks, x + lean * 0.5 * h, y + h * 0.454, z, 0.0109 * h, h * 0.928, 0.0109 * h, 0, 0, -lean)
    if (near && k !== 3) {
      let low = R(0.068, 0.222),
        n = floor(41 + h * 5.5)
      for (let i = 0; i < n; i++) {
        let f = mix(low, 0.994, i / (n - 1)),
          a = ph + i * 2.39996 + 0.26 * sin(i * 1.81)
        let span = (w * 0.616 * (1.007 - f) ** 0.74 + h * 0.014) * R(0.62, 1.08) * min(1, 0.24 + f * 6.8)
        let u = (0.41 + 0.535 * sm(0.0, 0.47, f) + 0.351 * f) * R(0.62, 1.11)
        let tint = new C(u * 0.83, u * 0.906, u)
        let bearing = 2.017 - 0.597 * f - 0.41 * sm(0.85, 1, f) + R(-0.167, 0.245)
        add(
          local[rand() < (k === 1 ? 0.37 : 0.64) ? 4 : 5],
          x + lean * f * h,
          y + h * f,
          z,
          span * R(0.71, 1.17),
          span,
          span,
          bearing,
          a,
          R(-0.81, 0.81),
          tint,
        )
      }
      if (h < 21) return
      // Fine gaps at the heart of each crown
      for (let i = 0; i < 2; i++)
        add(
          local[k],
          x,
          y,
          z,
          w * 0.51,
          h * 0.98,
          1,
          0,
          ph + (i * PI) / 2,
          -lean,
          c.clone().multiplyScalar(0.67),
        )
    } else {
      let cross = closer || hypot(x + 11, z + 25) < 48
      let dest = cross ? local[k] : distant[k]
      let copies = cross ? (h > 7 ? 3 : 2) : 1
      for (let i = 0; i < copies; i++) add(dest, x, y, z, w, h, 1, 0, ph + (i * PI) / copies, -lean, c)
    }
  }
  function distanceToBank(x, z) {
    return shore(x, z)
  }
  for (let [x, z, h, k, lean] of [
    [-13.43, -34.66, 9.82, 1, -0.071],
    [-14.7, -37.46, 11.94, 0, 0.012],
    [-13.49, -37.68, 8.77, 1, 0.016],
    [-11.96, -36.94, 6.26, 0, 0.079],
    [-11.26, -35.84, 2.53, 2, 0.147],
    [-12.79, -38.31, 9.64, 1, -0.038],
    [-16.01, -34.31, 8.79, 0, 0.021],
    [-15.02, -32.1, 6.45, 2, -0.101],
    [-17.8, -26.27, 10.71, 1, 0.059],
    [-18.47, -24.13, 9.84, 0, -0.06],
    [-16.9, -22.93, 4.21, 0, 0.045],
    [-17.92, -9.48, 12, 0, 0.07],
    [-16.38, -6.08, 10, 1, -0.089],
    [-13.9, -8.12, 7.92, 0, 0.015],
    [-14.36, -13.71, 10.23, 1, 0.01],
    [-6.22, 1.75, 11.27, 1, -0.027],
    [-5.06, 5.65, 6.85, 0, -0.022],
    [-4.18, 7.62, 7.65, 0, 0.154],
    [-18.7, 2.47, 9.4, 1, 0.019],
    [-20, 8.49, 12.99, 0, -0.018],
  ]) {
    tree(x, z, h, k, true, lean)
    placed.push([x, z])
  }
  for (let i = 0; i < 8350; i++) {
    let a = R(0, TAU),
      r = 1.028 + (i < 5100 ? R(0, 1.97) : R(0.65, 3.81))
    let x = CX + 37 * r * cos(a),
      z = CZ + 53 * r * sin(a),
      d = shore(x, z)
    if (
      d < 3.1 ||
      d < 6.3 + 4.51 * N(x * 0.061, z * 0.082) ||
      hypot(x - fireX, z - fireZ) < 5.63 ||
      hypot(x - photoX, z - photoZ) < 4.44 ||
      hypot(x - bellX, z - bellZ) < 4.92 ||
      hypot(x - startX, z - startZ) < 7.25 ||
      (abs(z - pierZ) < 3 && abs(x - pierX) < 7) ||
      (x < 0 && x > -16 && z < 2 && z > -21 && x > left(z) - 6)
    )
      continue
    let close = hypot(x + 10, z + 15) < 33
    if (close && placed.some(([u, v]) => (u - x) ** 2 + (v - z) ** 2 < 5.86)) continue
    if (close) placed.push([x, z])
    let thicket = N(x * 0.101, z * 0.072),
      rank = N(x * 0.022, z * 0.031) + R(-0.23, 0.22)
    if (thicket < -0.38 && rand() < 0.83) continue
    let species = rank > 0.234 && d > 11.62 ? 3 : choice([0, 1, 1, 2])
    let H = close ? R(3.8, 11.7) : R(2.3, 6.78) * (0.93 + 0.59 * thicket) * (0.93 + 0.25 * sm(13, 47, d))
    let near = close && species !== 3 && count++ < (mobile ? 29 : 68)
    tree(x, z, H, species, near, R(-0.114, 0.114))
  }
  // Shoreline shrubs, seed heads, loose stone and gravel gather in clumps.
  function grass(x, z, q, h, ang) {
    let y = ground(x, z),
      w = h * R(0.86, q === 6 ? 1.69 : 1.52)
    for (let j = 0; j < (q === 6 ? 3 : 2); j++) {
      let a = R(0.67, 1.14)
      add(
        local[q],
        x,
        y - h * 0.097,
        z,
        w,
        h * R(0.77, 1.1),
        1,
        R(-0.21, 0.21),
        ang + j * (q === 6 ? 1.047 : 1.57),
        R(-0.14, 0.16),
        new C(a * 0.84, a * 0.907, a),
      )
    }
  }
  function safe(x, z) {
    return (
      (abs(x - pierX) < 6.7 && abs(z - pierZ) < 1.88) ||
      hypot(x - fireX, z - fireZ) < 3.55 ||
      hypot(x - photoX, z - photoZ) < 2.33 ||
      hypot(x - bellX, z - bellZ) < 2.05 ||
      hypot(x - startX, z - startZ) < 2.66 ||
      (x > -12.38 && x < -10.32 && z < -22 && z > -31.44)
    )
  }
  for (let i = 0; i < 1490; i++) {
    let x = R(-41, 77),
      z = R(-108, 23)
    if (i < 610) {
      z = R(-75, 0.45)
      x = left(z) - R(0.1, 11.4)
    }
    if (shore(x, z) < 0.14 || safe(x, z) || N(x * 0.31, z * 0.29) < -0.24) continue
    let f = R(0.483, 1.13),
      m = R(3, 11)
    for (let k = 0; k < m; k++) {
      let X = x + R(-1.8, 1.8),
        Z = z + R(-1.8, 1.8),
        d = shore(X, Z),
        q = rand() < 0.19 ? 6 : 7
      if (
        (X < -7 && X > -8.2 && Z < -22 && Z > -29) ||
        d < 0.164 ||
        safe(X, Z) ||
        (d > 1.33 && d < 4.43 && rand() < 0.923)
      )
        continue
      let s = R(0.12, q === 6 ? 1.07 : 0.52) * f * mix(0.39, 1.22, sm(1.67, 6.61, d))
      grass(X, Z, q, s, R(0.0, TAU))
    }
  }
  for (let [x, z, h] of [
    [-14.24, -29, 1.19],
    [-13.61, -30.66, 0.76],
    [-12.6, -33.7, 1.24],
    [-10.61, -34, 0.59],
    [-10.14, -32.93, 0.87],
    [-14.41, -23.56, 0.6],
    [-12.94, -27.34, 0.47],
    [-13.93, -27.78, 0.57],
    [-12, -34, 0.99],
  ])
    grass(x, z, 6, h, 0)
  for (let i = 0; i < 4770; i++) {
    let a = R(0, TAU),
      d = R(0.93, i < 2400 ? 1.18 : 1.93)
    let x = CX + 36 * d * cos(a),
      z = CZ + 55 * d * sin(a)
    if (i < 1160) {
      z = R(-82, 6)
      x = left(z) - R(0.01, 2.03)
    }
    let v = shore(x, z),
      y = ground(x, z)
    if (
      (x < -7 && x > -8.5 && z < -22 && z > -29) ||
      v < -0.2 ||
      safe(x, z) ||
      (v > 1.07 && v < 4.6 && rand() < 0.9)
    )
      continue
    let s = R(0.053, v < 2 ? 0.338 : 0.89) ** 1.5 * R(0.61, 1.12),
      u = R(0.28, 0.92)
    if (v < 0.19) u *= 0.38
    add(
      s < 0.159 ? stones : rocks,
      x,
      y - s * 0.21,
      z,
      s * R(0.84, 1.65),
      s * R(0.51, 0.99),
      s,
      R(-0.52, 0.52),
      i,
      R(-0.35, 0.35),
      new C(u * 0.93, u * 0.998, u * 1.1),
    )
  }
  for (let i = 0; i < 8; i++) {
    leaves(i, local[i], i < 7)
    leaves(i, distant[i], false, true)
  }
  batch(new T.CylinderGeometry(0.073, 1, 1, 10), bark, trunks, true)

  const stone = mat(0x928c85, { map: tex('rock'), roughness: 0.94 })
  batch(new T.IcosahedronGeometry(1, 0), stone, stones, true)
  let rockG = new T.IcosahedronGeometry(1, 2),
    v = rockG.attributes.position
  for (let i = 0; i < v.count; i++) {
    let x = v.getX(i),
      y = v.getY(i),
      z = v.getZ(i),
      l = 1 + 0.237 * N(x * 2, z * 2 + y) + 0.062 * N(x * 3, z * 4) - 0.029 * abs(z * x)
    v.setXYZ(i, l * x, l * y, l * z)
  }
  rockG.computeVertexNormals()
  let roughRock = mat(0xc8c3bc, { roughness: 0.95 })
  roughRock.onBeforeCompile = (s) => {
    s.uniforms.granite = { value: tex('rock') }
    s.uniforms.snowMap = { value: tex('snow', false) }
    s.uniforms.dust = { value: tex('powder') }
    s.vertexShader =
      'varying vec3 stoneP; varying float up,level;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
 stoneP=p;
 up=normalize(mat3(instanceMatrix)*normal).y;
 level=position.y;
 `,
      )
    s.fragmentShader =
      'varying vec3 stoneP;varying float up,level;uniform sampler2D granite,snowMap,dust;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
 #include <color_fragment>
 vec2 coord=stoneP.xz+vec2(.37,-.69)*stoneP.y;
 vec3 grit=texture2D(granite,coord*.75).rgb;
 vec3 rock=texture2D(granite,coord*.32).rgb;
 vec3 pebble=diffuseColor.rgb*vec3(.78,.83,.91)*(grit*.89+rock*.59);
 vec2 bumps=texture2D(snowMap,coord*.617).rg;
 float fleck=texture2D(dust,coord*.56).r;
 float pack=smoothstep(.73,1.18,up*.79+level*.38+grit.r*.65+.54*(bumps.g-.5)-fleck*.31);
 vec3 frost=vec3(.46,.567,.716)*(.57+.81*fleck);
 diffuseColor.rgb=mix(pebble,frost,pack)*(.482+.51*smoothstep(-.01,.55,level));
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
 vec2 slope=texture2D(snowMap,coord*1.54).xy-.5;
 normal=normalize(normal+mat3(viewMatrix)*vec3(slope.x*.431,slope.y*.38,slope.y*.47));
 `,
        )
  }
  batch(rockG, roughRock, rocks, true)
}
forest()

// Small broken plates of shore ice, pebbles and grains on the thaw line.
{
  let pieces = [],
    bits = []
  let ice = mat(0xdbebfa, {
    map: tex('powder'),
    roughness: 0.27,
    normalMap: tex('snow', false),
    normalScale: new T.Vector2(0.43, 0.37),
  })
  let chip = mat(0xe3e8e9, { roughness: 0.4, map: tex('powder'), emissive: 0x16222e })
  seed = 1348
  for (let i = 0; i < 5980; i++) {
    let z = R(-70, 4)
    if (i < 2750) z = R(-29.32, -22.13)
    if (abs(z - pierZ) < 1.1) continue
    let w = N(1.38, z * 0.38) + 0.41 * N(0.99, z * 3.2),
      h = left(z)
    let d = R(0.002, 0.36) + 0.115 * w
    let x = h + d
    if (shore(x, z) > 0.047 || d < 0.015 || d > 0.112 * (0.83 + w) + 0.19 * rand()) continue
    let s = R(0.006, 0.066) * (1 - 0.78 * sm(0.085, 0.28, d)),
      k = R(0.57, 1.13)
    if (i < 2750) s *= 0.59
    add(
      s < 0.033 ? bits : pieces,
      x,
      R(-0.002, 0.007),
      z,
      s * 0.819,
      s * R(0.21, 0.467),
      s * 1.35,
      R(-0.14, 0.14),
      R(-1.48, 1.46),
      R(-0.22, 0.22),
      new C(k * 0.87, k * 0.93, k),
    )
  }
  batch(new T.IcosahedronGeometry(1, 0), ice, pieces)
  batch(new T.DodecahedronGeometry(1, 0), chip, bits)
}

function dustTexture() {
  let c = document.createElement('canvas')
  c.width = c.height = 128
  let x = c.getContext('2d'),
    g = x.createRadialGradient(64, 64, 1, 64, 64, 64)
  for (let [p, a] of [
    [0, 1],
    [0.25, 0.71],
    [0.58, 0.22],
    [1, 0],
  ])
    g.addColorStop(p, 'rgba(255,255,255,' + a + ')')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(c)
}
let puff = dustTexture()
const wisps = []
for (let i = 0; i < 42; i++) {
  let a = R(0, TAU),
    d = R(0.89, 1.085),
    o = new T.Sprite(
      new T.SpriteMaterial({
        map: puff,
        color: 0xdce7ef,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
      }),
    )
  o.scale.set(R(26, 61), R(3.6, 11.5), 1)
  o.position.set(CX + 36 * d * sin(a), R(0.3, 3.2), CZ + 52 * d * cos(a))
  world.add(o)
  wisps.push([o, o.position.x])
}
let flakes = Array.from({ length: 4500 }, () => [R(-21, 21), R(-10, 16), R(-21, 21)])
let snowGeo = new T.BufferGeometry()
snowGeo.setAttribute('position', new T.Float32BufferAttribute(flakes.flat(), 3))
let snow = new T.Points(
  snowGeo,
  shader(
    {},
    `uniform float t; varying float atten;
void main(){
vec3 p=position;p.y-=t*(.65+fract(p.x*.33)*.95);p.x+=t*.4+sin(t*1.2+p.z);p.z+=.32*cos(p.x+t);
vec3 d=mod(p-cameraPosition+vec3(21.,13.,21.),vec3(42.,26.,42.))-vec3(21.,13.,21.);
vec4 v=viewMatrix*vec4(cameraPosition+d,1.);
gl_Position=projectionMatrix*v;gl_PointSize=clamp(24./max(1.,-v.z),1.,13.);
atten=.81*(1.-smoothstep(11.,21.,length(d)))*smoothstep(.1,1.,length(d));}`,
    `uniform float night;varying float atten;void main(){gl_FragColor=vec4(vec3(1.-night*.26),atten*(1.-smoothstep(.08,.5,length(gl_PointCoord-.5))));}`,
    { transparent: true, depthWrite: false },
  ),
)
snow.frustumCulled = false
world.add(snow)

function light(p) {
  nU.value = night
  cU.value = cloud
  tU.value = time
  fogD.value = 0.00173 + 0.0054 * cloud
  world.fog.density = fogD.value
  world.fog.color
    .set(0x93a5bb)
    .lerp(new C(0xb2c0ca), cloud * 0.84)
    .lerp(new C(0x405875), night)
  rimLight.intensity = 0.444 - 0.382 * night
  hemi.intensity = mix(1.33, 0.32, night)
  hemi.color.set(0xe4efff).lerp(new C(0x92b9ff), night)
  hemi.groundColor.set(0xb4baca).lerp(new C(0x475882), night)
  sun.color.set(0xffddaf).lerp(new C(0xa5c9ff), night)
  sun.intensity = mix(2.21, 0.71, night) * (1 - cloud * 0.84)
  for (let m of flatPlant) m.color.set(0xf3f7ff).lerp(new C(0x4f6488), night)
  const anchor = sun.target.position
  if (!anchor.y || hypot(anchor.x - p.x, anchor.z - p.z) > 8) {
    anchor.set(p.x, 2, p.z)
    sun.position.copy(anchor).addScaledVector(sunDir, 97)
    renderer.shadowMap.needsUpdate = true
  }
  for (let [o, x] of wisps) {
    o.position.x = x + 4.1 * sin(time * 0.076 + x)
    o.material.opacity =
      (0.029 + cloud * 0.131) *
      (1 - 0.81 * night) *
      sm(19, 46, p.distanceTo(o.position)) *
      sm(15, 2, cam.position.y)
  }
  snowGeo.setDrawRange(0, floor(4500 * snowfall))
  wake.value.set(boat.position.x, boat.position.z, sin(boatYaw), -cos(boatYaw))
  awake.value = mix(awake.value, sm(0.05, 4.3, abs(boatSpeed)), dt * 5)
}

// Lodging and paths
const amber = new T.MeshBasicMaterial({ color: 0xffdd92 }),
  glass = new T.MeshBasicMaterial({ color: 0xffedbf })

function glow(p, x, y, z, size, color, opacity = 0.65) {
  let s = new T.Sprite(
    new T.SpriteMaterial({
      map: puff,
      color,
      transparent: true,
      opacity,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  )
  s.scale.set(size, size, 1)
  s.position.set(x, y, z)
  p.add(s)
  return s
}
function lamp(p, x, y, z, s = 1) {
  let g = group(p, x, y, z)
  g.scale.setScalar(s)
  tube(g, iron, 0.083, 0.107, 0.063, 0, 0.031, 0)
  tube(g, glass, 0.067, 0.079, 0.176, 0, 0.152, 0)
  tube(g, iron, 0.04, 0.116, 0.064, 0, 0.265, 0)
  tube(g, brass, 0.039, 0.04, 0.04, 0, 0.309, 0)
  for (let j of [-1, 1]) pole(g, iron, [j * 0.094, 0.04, 0], [j * 0.086, 0.266, 0], 0.009)
  path(
    g,
    iron,
    [
      [-0.069, 0.27, 0],
      [-0.073, 0.39, 0],
      [0, 0.421, 0],
      [0.073, 0.39, 0],
      [0.069, 0.27, 0],
    ],
    0.007,
  )
  glow(g, 0, 0.159, 0, 0.941, 0xffae4e, 0.166)
  return g
}
const pier = group(world, pierX, pierY, pierZ)
for (let k = 0; k < 36; k++) {
  let board = cube(pier, planks, 0.243, 0.117, R(2.02, 2.12), -3 + k * 0.25, -0.064, 0)
  let uv = board.geometry.attributes.uv
  for (let j = 0; j < uv.count; j++)
    uv.setXY(j, (k % 7) * 1.1 + uv.getX(j) * 0.92, 0.84 * uv.getY(j) + 0.013 * (k % 11))
  board.rotation.y = R(-0.012, 0.012)
}
for (let side of [-1, 1]) {
  cube(pier, wood, 9.12, 0.18, 0.15, 1.41, -0.189, side * 0.785)
  for (let i = 0; i < 4; i++) {
    let x = -2.71 + i * 2.79,
      z = side * 0.963
    tube(pier, wood, 0.103, 0.128, 2.15, x, -0.518, z)
    for (let k = 0; k < 3; k++) tube(pier, rope, 0.113, 0.113, 0.036, x, 0.36 + 0.037 * k, z)
    if (i === 3 || i === 0) lamp(pier, x, 0.56, z, 0.94)
    if (i < 3 && (side === -1 || i < 2))
      path(
        pier,
        rope,
        [
          [x, 0.4, z],
          [x + 1.4, 0.169, z],
          [x + 2.8, 0.4, z],
        ],
        0.018,
      )
  }
}
let dockLight = new T.PointLight(0xff983f, 3, 6)
dockLight.position.set(5.5, 1.09, -0.86)
pier.add(dockLight)
const homeX = pierX + 5,
  homeZ = pierZ + 2.1
let boat = group(world, homeX, 0, homeZ),
  teal = mat(0x274949),
  oars = []
function makeBoat() {
  const n = 26
  for (let side of [-1, 1]) {
    let lip = [],
      trim = [],
      xyz = [],
      ids = [],
      cols = [],
      uv = []
    for (let i = 0; i <= n; i++) {
      let z = ((i / n) * 2 - 1) * 1.94,
        f = z / 1.94,
        k = pow(max(0, 1 - f * f), 0.72),
        w = (0.01 + k * 0.676) * side,
        b = 0.401 + 0.24 * f ** 4
      for (let [j, [x, y]] of [
        [0, -0.219],
        [w * 0.63, -0.186],
        [w * 0.905, 0.097],
        [w, b - 0.065],
        [w, b],
      ].entries()) {
        xyz.push(x, y, z)
        uv.push(i / n, j * 0.25)
        cols.push(...new C(j === 4 ? 0xb68858 : 0x335459).toArray())
        let a = i * 5 + j
        if (i < n && j < 4) ids.push(a, a + 5, a + 6, a + 6, a + 1, a)
      }
      lip.push([w, b, z])
      trim.push([w * 0.971, b - 0.13, z])
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(ids)
    g.computeVertexNormals()
    mesh(
      boat,
      g,
      mat(0xffffff, {
        vertexColors: true,
        side: T.DoubleSide,
        normalMap: tex('woodgroove', false),
        normalScale: new T.Vector2(0.39, 0.39),
      }),
    )
    path(boat, cedar, lip, 0.046)
    path(boat, brass, trim, 0.012)
    let o = group(boat, 0.624 * side, 0.4, 0)
    pole(o, cedar, [-0.51 * side, 0.1, 0], [1.38 * side, -0.47, 0], 0.031, 0.037)
    ball(o, cedar, 0.381, 0.033, 0.125, 1.26 * side, -0.441, 0).rotation.z = -side * 0.27
    oars.push(o)
  }
  for (let i = -8; i <= 8; i++)
    cube(boat, planks, 1.02 * (1 - (i / 10) ** 2) ** 0.8, 0.069, 0.155, 0, 0.083, i * 0.164)
  for (let i of [-1, 0, 1]) cube(boat, cedar, i === 0 ? 1.316 : 1.092, 0.058, 0.318, 0, 0.33, i * 0.91)
  lamp(boat, 0, 0.17, -1.48, 0.9)
}
makeBoat()
const fy = ground(fireX, fireZ),
  camp = group(world, fireX, fy, fireZ)
const granite = mat(0x797a76, { map: tex('rock') }),
  flames = [],
  coals = [],
  logs = []
for (let i = 0; i < 14; i++) {
  let a = (i / 14) * TAU
  let rock = mesh(
    camp,
    new T.DodecahedronGeometry(R(0.174, 0.208), 1),
    granite,
    0.7 * cos(a),
    0.063,
    0.7 * sin(a),
  )
  rock.rotation.set(i, 0.4 * i, a)
}
for (let i = 0; i < 6; i++) {
  let a = (TAU * i) / 6
  pole(
    camp,
    bark,
    [0.555 * cos(a), 0.092, 0.55 * sin(a)],
    [-0.16 * cos(a), 0.356 + 0.045 * sin(5 * a), -0.16 * sin(a)],
    0.071,
    0.057,
  )
}
let sparks = group(camp),
  fireLight = new T.PointLight(0xff8634, 6, 9)
camp.add(fireLight)
fireLight.position.set(0, 0.81, 0)

// The moving tips have different turbulence phases but share the updraft.
const fireCore = glow(sparks, 0, 0.58, 0, 2.64, 0xff6612, 0.187)
let char = mat(0x433326, { map: tex('bark'), bumpMap: tex('bark'), bumpScale: 0.015 })
const warmCoal = mat(0x420b04, { map: tex('bark'), emissive: 0xd13409, emissiveIntensity: 2.1 })
for (let i = 0; i < 52; i++) {
  let angle = R(0, TAU),
    d = R(0.012, 0.57),
    r = R(0.024, 0.127)
  let k = mesh(camp, new T.DodecahedronGeometry(r, 0), char, d * cos(angle), 0.036, d * sin(angle))
  k.scale.set(1, 0.72, 1.18)
  if (i < 33) {
    let ember = mesh(
      sparks,
      new T.DodecahedronGeometry(r * 0.61, 0),
      warmCoal,
      d * cos(angle),
      0.081,
      d * sin(angle),
      false,
    )
    ember.scale.set(1.7, 0.54, 0.74)
  }
}
for (let j = 0; j < 11; j++) {
  let rad = j * 0.003 + (j / 10) ** 0.73 * 0.359,
    a = TAU * 0.382 * j
  let h = R(0.89, 1.427) - rad * 0.97,
    dx = sin(a) * rad,
    dz = cos(a) * rad
  let fm = shader(
    { id: { value: j * 0.971 } },
    wVert,
    globals +
      `
 uniform float id;
 void main(){
 float x=vUv.x-.5,y=vUv.y;
 float clock=t*1.58+id*11.3;
 vec2 xy=vec2(x*3.8,y*2.31-clock*1.49);
 float m=fbm(xy*.964+fbm(xy*1.42+id));
 float wavy=fbm(xy*.91+vec2(23.2,45.37));
 float u=abs(x+(wavy-.54)*(.26+y*.94)+.053*sin(7.*y+clock*2.)+.034);
 float k=clamp(.89-1.24*y-.16*cos(clock*3.2)+(.45-m)*1.93-u*2.65,0.,1.);
 float cover=smoothstep(.0,.32,k)*smoothstep(.027,.19,y)*(1.-smoothstep(.74,.985,y))*(1.-smoothstep(.31,.48,abs(x)));
 vec3 c=mix(vec3(1.14,.077,.002),vec3(2.32,.56,.016),k);
 c+=vec3(1.49,1.26,.55)*k*k;
 gl_FragColor=vec4(c,cover*(.52+.31*k));
 ` +
      closeFrag,
    { side: T.DoubleSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending },
  )
  let o = mesh(sparks, new T.PlaneGeometry(0.59 - rad * 0.408, h), fm, dx, 0.103 + 0.5 * h, dz, false)
  o.rotation.y = a
  o.rotation.z = R(-0.278, 0.276)
}
for (let i = 0; i < 30; i++) coals.push(glow(sparks, 0, 0, 0, R(0.008, 0.029), 0xff9c41, 0.86))

for (let a of [0.17 * PI, 1.37 * PI]) {
  let g = group(camp, 2.25 * cos(a), 0, 2.25 * sin(a))
  g.rotation.y = -a
  for (let z of [-0.77, 0.77]) pole(g, wood, [-0.33, 0.16, z], [0.33, 0.16, z], 0.164)
  for (let x of [-0.13, 0.13]) cube(g, wood, 0.251, 0.125, 2.25, x, 0.371, 0)
  lamp(g, 0.05, 0.44, 0.884)
}
const tent = group(camp, -2.62, -0.04, 3.1)
tent.rotation.y = 2.45
let ochre = mat(0xa16d46, { side: T.DoubleSide, map: tex('powder'), bumpMap: tex('bark'), bumpScale: 0.013 })
for (let side of [-1, 1]) {
  let m = cube(tent, ochre, 0.039, 2.44, 2.95, 0.73 * side, 0.86, 0)
  m.rotation.z = side * 0.657
  for (let end of [-1, 1]) pole(tent, iron, [0, 1.875, end * 1.51], [side * 1.54, -0.143, end * 1.51], 0.035)
}
pole(tent, wood, [0, 1.88, -1.6], [0, 1.88, 1.6], 0.047)
cube(tent, teal, 2.79, 0.14, 2.95, 0, 0.02, 0)
for (let j of [-0.55, 0.55]) ball(tent, mat(0x6a6651), 0.41, 0.13, 0.95, j, 0.15, 0)
lamp(tent, 0, 0.115, 1.1, 1.37)
let campGlow = new T.PointLight(0xff903d, 1.91, 4.5)
tent.add(campGlow)
campGlow.position.set(0, 0.64, 0.67)
const bell = group(world, bellX, ground(bellX, bellZ), bellZ)
bell.rotation.y = 0.98
for (let s of [-1, 1]) {
  tube(bell, wood, 0.079, 0.11, 3, 0.97 * s, 1.23, 0)
  pole(bell, wood, [0.968 * s, 1.81, 0], [0.34 * s, 2.477, 0], 0.066)
}
cube(bell, cedar, 2.66, 0.149, 0.21, 0, 2.55, 0)
lamp(bell, 0.96, 2.74, 0)
const chimes = []
for (let j = -3; j <= 3; j++) {
  let g = group(bell, j * 0.157, 2.47, 0),
    h = 1.18 - abs(j) * 0.131
  tube(g, rope, 0.005, 0.005, 0.29, 0, -0.144, 0, 5)
  tube(g, brass, 0.044, 0.044, h, 0, -0.27 - 0.5 * h, 0, 16)
  tube(g, iron, 0.047, 0.047, 0.018, 0, -h - 0.25, 0)
  chimes.push(g)
}
const memory = group(world, photoX, ground(photoX, photoZ), photoZ)
memory.rotation.y = 0.65
for (let z of [-0.36, 0.49]) for (let x of [-0.57, 0.57]) cube(memory, wood, 0.078, 1.05, 0.078, x, 0.307, z)
cube(memory, cedar, 1.48, 0.111, 1.12, 0, 0.923, 0)
let polaroid = group(memory, -0.27, 1.237, -0.05)
polaroid.rotation.x = -0.35
cube(polaroid, mat(0xe8decb), 0.481, 0.548, 0.024)
mesh(
  polaroid,
  new T.PlaneGeometry(0.427, 0.427),
  new T.MeshBasicMaterial({ map: tex('photo', true, false) }),
  0,
  0.029,
  0.0135,
)
lamp(memory, 0.48, 0.99, -0.266)
cube(memory, iron, 0.362, 0.21, 0.158, 0.289, 1.094, 0.2)
let lens = tube(memory, iron, 0.106, 0.108, 0.185, 0.298, 1.107, 0.362)
lens.rotation.x = PI * 0.5
tube(memory, brass, 0.1, 0.102, 0.01, 0.298, 1.107, 0.451).rotation.x = PI * 0.5
ball(memory, mat(0x101f29, { metalness: 0.24, roughness: 0.18 }), 0.091, 0.091, 0.028, 0.298, 1.107, 0.466)
cube(memory, iron, 0.109, 0.077, 0.135, 0.28, 1.224, 0.193)
obstacles.push(
  [photoX, photoZ, 0.82],
  [fireX, fireZ, 0.72],
  [fireX - 2.62, fireZ + 3.1, 1.66],
  [bellX, bellZ, 0.38],
)
// Region-specific landing and deck heights.
const onDeck = (x, z) => abs(z - pierZ) < 1.075 && x > pierX - 3.13 && x < pierX + 5.94
function foundation(x, z) {
  return onDeck(x, z) ? max(ground(x, z), pierY) : ground(x, z)
}
let lit = true,
  ringStart = -40,
  riding = false,
  boatYaw = PI * 0.5,
  boatSpeed = 0,
  stepCycle = 0
function animateProps() {
  fireLight.intensity = lit ? 3.8 + 0.37 * sin(13 * time) + 0.48 * sin(21 * time) + rand() * 0.56 : 0
  sparks.visible = lit
  for (let [i, f] of flames.entries()) {
    let a = time * 5 + i * 22,
      v = sin(a) + 0.63 * sin(i + time * 12)
    f.position.y = 0.44 + v * 0.067
    f.scale.y = 0.61 + 0.19 * v
    f.material.opacity = 0.83 + 0.12 * sin(7 * a)
  }
  for (let [i, p] of coals.entries()) {
    let a = (time * 0.56 + i * 0.319) % 1
    p.position.set(0.32 * sin(i) + 0.2 * sin(a * 4 + i), 0.29 + 1.46 * a, 0.23 * cos(i * 4))
    p.material.opacity = 1 - a
  }
  for (let [i, g] of chimes.entries()) {
    let d = time - ringStart - i * 0.085
    g.rotation.x = 0.027 * sin(time * 2.1 + i) + max(0, d > 0 ? 0.49 * exp(-1.21 * d) : 0) * sin(d * 10.4)
  }
  boat.position.y = 0.014 * sin(time * 1.62)
  boat.rotation.set(0.011 * sin(time * 2.2), -boatYaw, 0.016 * sin(1.38 * time) + boatSpeed * 0.002, 'YXZ')
  for (let [i, o] of oars.entries()) {
    o.rotation.y = (i ? 1 : -1) * sin(stepCycle) * boatSpeed * 0.071
    o.rotation.z = (i ? 1 : -1) * (0.1 + cos(stepCycle) * boatSpeed * 0.032)
  }
}

// Segmented human rig. Ring dimensions and dual projections are in the coordinates
// of the costume contact sheet. The volume, folds, protrusions, joints and dynamics
// remain in object space as the player moves the camera.
const traveller = group(),
  rig = group(traveller),
  fabric = tex('walker', true, false)
rig.scale.setScalar(1.836 / 1196)
const rimLight = new T.DirectionalLight(0xffe0b9, 1.3)
rimLight.position.set(-18, 8, 10)
world.add(rimLight)
let materialCache = {}
function projection(kind) {
  if (materialCache[kind]) return materialCache[kind]
  let m = mat(0xffffff, {
    map: fabric,
    side: T.DoubleSide,
    roughness: kind === 'hide' ? 0.72 : kind === 'hair' ? 0.58 : 0.97,
  })
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 otherUV;attribute vec3 sideUV;varying vec3 sideCoord;varying vec3 secondCoord;varying vec3 tailPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nsecondCoord=otherUV;sideCoord=sideUV;tailPos=position;',
      )
    s.fragmentShader =
      'varying vec3 sideCoord;varying vec3 secondCoord;varying vec3 tailPos;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
  vec3 coat=mix(texture2D(map,vMapUv).rgb,texture2D(map,secondCoord.xy).rgb,secondCoord.z);
  if(sideCoord.z>0.)coat=mix(coat,texture2D(map,sideCoord.xy).rgb,sideCoord.z);
  float lint=fract(sin(dot(floor(tailPos.xy*1.2+tailPos.z*vec2(.26,.53)),vec2(67.07,32.43)))*213.618);
  float grain=0.938+.112*lint;
  diffuseColor.rgb*=coat*grain*1.16;
 `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
  vec3 q=vec3(tailPos.x*1.1,tailPos.y*.66,tailPos.z);
  vec3 bump=vec3(sin(q.z+q.y),sin(q.x+q.z),cos(q.y-q.x));
  normal=normalize(normal+.042*bump);
 `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
  float trim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
  outgoingLight+=vec3(.125,.095,.055)*trim*max(normal.x+.33,0.)*smoothstep(.16,1.65,ambientRef);
  #include <opaque_fragment>
 `.replace('ambientRef', 'dot(reflectedLight.indirectDiffuse,vec3(3.0))'),
        )
  }
  materialCache[kind] = m
  return m
}
const origin = [359, 1222, 0]
function joint(parent, ref, d) {
  let g = group(parent, d[0] - ref[0], ref[1] - d[1], d[2] - ref[2])
  g.userData.at = d
  return g
}
const hip = joint(rig, origin, [359, 662, 0]),
  torso = joint(hip, hip.userData.at, [359, 552, 0]),
  skull = joint(torso, torso.userData.at, [360, 191, 0])
function forward(p, at) {
  return joint(p, p.userData.at, at)
}
const num = (x) => Math.pow(Math.abs(x), 0.925) * Math.sign(x)
function garment(parent, rows, opt = {}) {
  let points = [],
    st = [],
    alt = [],
    sideData = [],
    idx = [],
    sectors = opt.sectors || 56
  let ref = parent.userData.at,
    anchor = opt.center || [359, 886]
  let fit = rows.map(
    ([y, l, r, h, z = 0, a = anchor[1] - (r - anchor[0]), b = anchor[1] - (l - anchor[0]), u = y]) => [
      y,
      l,
      r,
      h,
      z,
      a,
      b,
      u,
    ],
  )
  let steps = []
  for (let j = 0; j < fit.length - 1; j++) {
    let a = fit[max(0, j - 1)],
      b = fit[j],
      c = fit[j + 1],
      d = fit[min(j + 2, fit.length - 1)]
    let n = clamp(Math.ceil(abs(c[0] - b[0]) / (opt.density || 5)), 2, 30)
    for (let i = 0; i < n; i++) {
      let u = i / n
      steps.push(
        b.map((s, k) =>
          k === 0 || k === 7
            ? mix(s, c[k], u)
            : s +
              0.5 *
                u *
                (c[k] -
                  a[k] +
                  u * (2 * a[k] - 5 * s + 4 * c[k] - d[k] + u * (-a[k] + 3 * s - 3 * c[k] + d[k]))),
        ),
      )
    }
  }
  steps.push(fit.at(-1))
  let stride = sectors + 1
  for (let j = 0; j < steps.length; j++) {
    let [y, l, r, h, cz, fl, fr, fy] = steps[j],
      w = (r - l) * 0.5,
      m = (l + r) * 0.5
    for (let i = 0; i <= sectors; i++) {
      let a = (i * TAU) / sectors,
        f = num(sin(a)),
        b = num(cos(a)),
        rad = 1
      let t = clamp((y - fit[0][0]) / (fit.at(-1)[0] - fit[0][0])),
        s = sin(t * PI)
      let wrinkle = (opt.ridges || 0) * (0.75 + 0.25 * sin(y * 0.072))
      let bend =
        wrinkle *
        (sin(y * 0.112 + 2 * sin(a * 3 + y * 0.026)) + 1.6 * sin(y * 0.053 + a * 4) + sin(a * 7 + y * 0.02)) *
        0.55
      let radius = min(w, h)
      rad +=
        clamp((bend + wrinkle * 0.5 * cos(a * 9 - y * 0.015)) * s, -radius * 0.085, radius * 0.089) /
        max(radius, 1)
      let x = m + f * w * rad,
        z = cz + h * b * rad
      let verts = [x, y, z]
      if (opt.adjust) opt.adjust(verts, f, b, a, t)
      let safe = Math.min(opt.pad ?? 3, abs(w) * 0.32)
      let ux = m + f * max(0.05, w - safe),
        uy = y,
        ax = (fl + fr) * 0.5 - f * max(0.05, (fr - fl) * 0.5 - safe)
      let k = sm(0.31, -0.31, b)
      let coords = [ux, uy, ax, fy, k]
      if (opt.uv) opt.uv(coords, f, b, y, x, z)
      if (opt.onlyBack) coords[4] = 0
      if (opt.onlyFront) coords[4] = 1
      let side = opt.side ? opt.side(y, m, w, f, b, x, z) : [0, 0, 0]
      sideData.push(side[0] / 1254, 1 - side[1] / 1254, side[2])
      points.push(verts[0] - ref[0], ref[1] - verts[1], verts[2] - ref[2])
      st.push(coords[0] / 1254, 1 - coords[1] / 1254)
      alt.push(coords[2] / 1254, 1 - coords[3] / 1254, coords[4])
      let p = j * stride + i
      if (i < sectors && j) idx.push(p - stride, p, p + 1, p - stride, p + 1, p - stride + 1)
    }
  }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(st, 2))
  g.setAttribute('otherUV', new T.Float32BufferAttribute(alt, 3))
  g.setAttribute('sideUV', new T.Float32BufferAttribute(sideData, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  let nr = g.attributes.normal
  for (let j = 0; j < steps.length; j++) {
    let a = j * stride,
      b = a + sectors,
      n = new V().fromBufferAttribute(nr, a).add(new V().fromBufferAttribute(nr, b)).normalize()
    nr.setXYZ(a, n.x, n.y, n.z)
    nr.setXYZ(b, n.x, n.y, n.z)
  }
  let out = mesh(parent, g, projection(opt.kind || 'cloth'))
  out.castShadow = false
  return out
}
const darkHair = mat(0x131312, { roughness: 0.73 }),
  leatherDark = mat(0x291f19),
  shoeBottom = mat(0x211f1c),
  blackGlass = mat(0x281e16, { roughness: 0.23, metalness: 0.4 })
// Natural volume of skull, jaw and ears and a textured hairline.
garment(
  skull,
  [
    [88, 357, 364, 5, 0],
    [127, 325, 395, 35],
    [171, 326, 398, 42, 5, 854, 924],
    [193, 322, 402, 44, 4, 850, 926],
    [229, 310, 413, 39, 4, 851, 923],
  ],
  { pad: 6, kind: 'hide' },
)
garment(
  skull,
  [
    [31, 355, 370, 5, 2, 881, 899],
    [38, 330, 396, 31, 4, 861, 909],
    [52, 311, 411, 50, 4, 840, 928],
    [72, 302, 420, 62, 2, 828, 942],
    [94, 302, 418, 70, 2, 827, 942],
    [108, 307, 414, 71, 4, 834, 939],
    [124, 311, 411, 67, 1, 839, 937],
    [141, 317, 406, 57, -3, 845, 931],
    [157, 327, 398, 43, -11, 851, 925],
    [170, 335, 391, 29, -22, 860, 917],
    [174, 351, 378, 12, -27, 873, 904],
    [175, 361, 362, 2, -27, 887, 889],
  ],
  {
    kind: 'hide',
    pad: 2.8,
    density: 2,
    sectors: 82,
    side: (y, m, w, f, b) => [
      f < 0 ? 926 + b * 14 : 847 - b * 14,
      min(y + 3, 153),
      0.94 * sm(0.37, 0.118, abs(b)) * sm(105, 119, y) * sm(161, 137, y),
    ],
    adjust: (v, f, b) => {
      let [x, y, z] = v,
        d = x - 360
      if (b < 0)
        v[2] -=
          exp((-d * d) / 102 - (y - 120) ** 2 / 151) * 16 +
          exp((-d * d) / 620 - (y - 142) ** 2 / 99) * 3.7 +
          exp((-d * d) / 280 - (y - 162) ** 2 / 73) * 7
    },
    uv: (a, f, b, y) => {
      a[4] = sm(0.035, -0.415, b)
      if (y > 75 && y < 172) {
        let L = sm(0.8, 0.996, abs(f)),
          g = sm(82, 116, y) * (1 - sm(146, 171, y))
        a[2] = mix(a[2], (f > 0 ? 848 : 927) + (f > 0 ? 1 : -1) * (6 * (1 - g) + 8 * (1 + b) * g), L)
        a[3] = mix(a[3], y + 2 * L, sm(0.25, -0.3, b))
        if (b < 0.48 && b > -0.4) a[4] = max(a[4], sm(0.45, 0.05, b) * sm(77, 121, y))
      }
    },
  },
)
garment(
  skull,
  [
    [27, 356, 367, 5, 0, 882, 896],
    [32, 335, 390, 21, 1, 859, 910],
    [45, 319, 408, 42, 1, 846, 925],
    [59, 301, 418, 58, 2, 830, 937],
    [76, 298, 423, 67, 3, 824, 943],
    [100, 302, 419, 69, 6, 828, 941],
    [124, 312, 410, 62, 10, 835, 937],
    [145, 321, 403, 53, 15, 839, 931],
    [161, 329, 397, 38, 20, 844, 928],
    [171, 338, 390, 29, 20, 853, 918],
    [172, 346, 376, 20, 19, 863, 913],
  ],
  {
    kind: 'hair',
    ridges: 1.38,
    sectors: 85,
    density: 2,
    pad: 3.5,
    onlyBack: true,
    adjust: (v, f, b, a, t) => {
      let front = sm(0.2, -0.76, b)
      v[2] += sm(-0.28, -0.88, b) * sm(31, 71, v[1]) * 31
      v[1] -= front * max(0, v[1] - 50) * 0.89 + max(-b, 0) * 2
      v[0] += sin(21 * a + v[1] * 0.082) * 0.87
      v[2] += sin(17 * a + v[1] * 0.107) * 1.29
    },
  },
)
for (let d of [-1, 1]) {
  let p = forward(skull, [360 + 53 * d, 130, 1]),
    fl = d < 0 ? 938 : 834
  garment(
    p,
    [
      [112, 357 + 53 * d, 365 + 53 * d, 3, -3, fl - 3, fl + 3],
      [120, 353 + 53 * d, 368 + 53 * d, 9, -3, fl - 5, fl + 6],
      [134, 354 + 53 * d, 367 + 53 * d, 9, -3, fl - 6, fl + 5],
      [145, 358 + 53 * d, 363 + 53 * d, 3, -3, fl - 4, fl + 1],
    ],
    {
      kind: 'hide',
      pad: 2,
      uv: (a, f, b, y) => {
        a[4] = 0.95
        a[2] = d < 0 ? 936 + b * 5 : 839 - b * 5
        a[3] = clamp(y, 118, 141)
      },
    },
  )
  pole(skull, leatherDark, [43 * d, 89, -51], [58 * d, 74, -3], 1.31, 1.08)
}
// Stray tapered strands at the crown.
{
  let pts = [],
    indices = []
  for (let j = 0; j < 760; j++) {
    let a = R(0, TAU),
      phi = R(0.03, 1.78),
      w = R(0.23, 0.71),
      off = R(-2.5, 0.45)
    if (cos(a) < -0.25 && phi > 0.72) continue
    let start = pts.length / 3
    for (let i = 0; i <= 6; i++) {
      let t = i / 6,
        A = a + 0.39 * t,
        P = phi + 0.164 * t,
        r = (1 + 0.069 * sin(t * PI)) * sin(P)
      let x = r * 62 * sin(A),
        z = 6 + r * 69 * cos(A),
        y = 94 + (1 + 0.052 * sin(t * PI)) * 67.1 * cos(P) + off
      pts.push(x - w * (1 - t), y, z, x + w * (1 - t), y + 0.24, z)
      if (i < 6) {
        let h = start + 2 * i
        indices.push(h, h + 1, h + 2, h + 1, h + 3, h + 2)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  darkHair.side = T.DoubleSide
  mesh(skull, g, darkHair, 0, 0, 0, false)
}
// Soft shell and collar, shoulders drop outside the collar line.
garment(
  torso,
  [
    [188, 333, 396, 35, 3, 845, 930],
    [202, 316, 413, 60, 4, 839, 939],
    [216, 291, 435, 72, 3, 821, 953],
    [230, 260, 462, 81, 1, 796, 978],
    [245, 241, 485, 87, 1, 772, 1006],
    [265, 231, 493, 94, 1, 752, 1021],
    [301, 245, 486, 99, 0, 770, 1008],
    [357, 258, 477, 98, 3, 783, 996],
    [401, 258, 473, 96, 5, 786, 995],
    [450, 254, 469, 95, 2, 786, 993],
    [483, 247, 473, 91, 0, 770, 1000],
    [529, 241, 480, 93, -1, 765, 1006],
    [574, 235, 487, 97, 0, 761, 1014],
    [595, 237, 482, 96, 0, 762, 1012],
    [610, 240, 484, 94, 0, 763, 1009],
    [621, 244, 482, 90, 2, 765, 1006],
    [624, 246, 475, 86, 2, 769, 1004],
    [627, 261, 462, 53],
    [627, 350, 370, 3],
  ],
  {
    ridges: 2.21,
    density: 4,
    sectors: 84,
    side: (y, m, w, f, b, x) => {
      let mask = sm(391, 420, y) * sm(443, 425, x) * sm(0.02, 0.35, b)
      if (mask > 0.0001) return [302 + abs(x - 335) * 0.622, 262 + (y - 392) * 0.631, mask]
      return [308 + b * 53, clamp(272 + (y - 238) * 0.353, 265, 411), sm(0.415, 0.073, abs(b))]
    },
    uv: (v, f, b, y) => {
      if (y < 238 && b < -0.64) {
        v[3] = max(200, v[3])
      }
      if (y > 615) {
        v[1] = min(v[1], 618)
        v[3] = min(v[3], 615)
      }
    },
  },
)
garment(
  torso,
  [
    [170, 327, 398, 45, 2, 847, 928, 181],
    [178, 321, 405, 55, 4, 844, 930, 184],
    [196, 310, 416, 71, 1, 837, 940],
    [210, 300, 426, 78, 2, 827, 952],
    [214, 300, 427, 80, 2, 827, 952],
  ],
  {
    pad: 1.2,
    density: 3,
    side: (y, m, w, f, b) => [362 + w * b * 0.61, y + 4, 0.9 * sm(0.71, 0.23, abs(b))],
    adjust: (v, f, b) => {
      if (b < 0) v[1] += sm(0, -0.86, b) * (15 + 26 * exp(-((abs(f) - 0.62) ** 2) * 33))
    },
    uv: (v, f, b, y) => {
      v[3] += y > 192 ? sm(0, -0.86, b) * (17 + 24 * exp(-((abs(f) - 0.62) ** 2) * 33)) : 0
    },
  },
)
const limbs = []
for (let d of [-1, 1]) {
  const right = d > 0
  let upper = forward(torso, [361 + d * 123, 282, 0]),
    lower = forward(upper, [360 + d * 147, 449, 2])
  let armRows = right
    ? [
        [241, 469, 474, 3, 1, 789, 794],
        [251, 461, 492, 35, 0, 764, 799],
        [273, 457, 507, 57, 0, 744, 799],
        [303, 469, 521, 59, 0, 737, 793],
        [364, 477, 539, 54, 5, 718, 790],
        [404, 473, 545, 52, 12, 709, 786],
        [443, 466, 549, 53, 12, 702, 785],
        [468, 475, 551, 45, 11, 699, 776],
      ]
    : [
        [240, 248, 256, 3, 0, 980, 990],
        [251, 230, 265, 36, 0, 973, 1015],
        [273, 220, 267, 57, 0, 972, 1036],
        [305, 208, 269, 59, 1, 982, 1046],
        [359, 191, 267, 57, 4, 991, 1065],
        [404, 185, 259, 53, 10, 996, 1071],
        [448, 174, 251, 52, 13, 1000, 1076],
        [468, 174, 245, 46, 11, 1001, 1076],
      ]
  garment(upper, armRows, {
    ridges: 2.6,
    pad: 7,
    side: (y, m, w, f, b) => [
      m + min(w * 0.88, 23) * (b + 0.11 * sin(y * 0.1)),
      max(y, 266),
      0.95 * sm(0.78, 0.18, abs(b)),
    ],
    uv: (a, f, b, y) => {
      let t = sm(0.79, 1, abs(f))
      a[0] -= f * t * 6
      a[2] += f * t * 9
    },
  })
  garment(
    lower,
    right
      ? [
          [422, 472, 536, 42, 9, 702, 777],
          [453, 469, 549, 51, 14, 701, 780],
          [484, 475, 552, 52, 14, 698, 776],
          [517, 485, 553, 48, 8, 695, 772],
          [540, 489, 550, 49, 2, 696, 767],
          [569, 489, 554, 46, -2, 699, 764],
          [590, 484, 547, 43, -10, 698, 767],
          [612, 485, 537, 39, -16, 706, 764],
          [628, 487, 534, 39, -19, 712, 764, 631],
          [633, 492, 530, 35, -18, 718, 760, 634],
        ]
      : [
          [421, 183, 254, 43, 10, 1000, 1071],
          [446, 179, 255, 51, 13, 1000, 1075],
          [483, 174, 241, 52, 11, 1007, 1078],
          [505, 171, 230, 49, 9, 1011, 1078],
          [532, 163, 226, 46, 7, 1015, 1077],
          [556, 167, 220, 49, 1, 1016, 1074],
          [583, 161, 214, 46, -6, 1013, 1075],
          [607, 174, 211, 38, -11, 1011, 1069],
          [630, 177, 219, 37, -14, 1016, 1061, 633],
          [635, 180, 215, 33, -16, 1020, 1057, 636],
        ],
    {
      ridges: 3.21,
      pad: 6.4,
      density: 3.5,
      side: (y, m, w, f, b) => [m + w * 0.87 * b, y, 0.975 * sm(0.75, 0.24, abs(b))],
      uv: (a, f, b, y) => {
        let t = sm(0.76, 1, abs(f))
        a[0] -= f * t * 5
        a[2] += f * t * 8
      },
    },
  )
  garment(
    lower,
    right
      ? [
          [615, 496, 520, 22, -20, 727, 759, 646],
          [643, 485, 526, 29, -23, 721, 763, 647],
          [675, 496, 525, 27, -28, 723, 752, 679],
          [698, 490, 518, 23, -38, 730, 757, 702],
          [714, 484, 504, 12, -51, 744, 765, 723],
          [721, 486, 496, 6, -58, 752, 762, 728],
        ]
      : [
          [616, 184, 205, 21, -17, 1023, 1043, 646],
          [642, 185, 211, 29, -21, 1019, 1051, 655],
          [674, 184, 210, 27, -26, 1019, 1051, 678],
          [695, 191, 214, 22, -36, 1011, 1042, 700],
          [716, 209, 226, 12, -49, 1007, 1024, 722],
          [722, 219, 225, 5, -53, 1008, 1018, 726],
        ],
    { kind: 'hide', pad: 2 },
  )
  let thigh = forward(hip, [356 + d * 58, 656, 0]),
    calf = forward(thigh, [356 + d * 65, 896, -1]),
    foot = forward(calf, [354 + d * 74, 1145, 0])
  garment(
    thigh,
    right
      ? [
          [574, 358, 458, 56, 3, 784, 885, 635],
          [609, 346, 475, 76, 3, 773, 886, 635],
          [651, 348, 477, 82, 2, 770, 888],
          [678, 350, 478, 82, 0, 771, 889],
          [723, 355, 477, 80, -1, 772, 885],
          [774, 363, 475, 70, 0, 769, 881],
          [814, 368, 472, 67, -2, 771, 875],
          [855, 378, 466, 59, -4, 776, 864],
          [891, 380, 468, 55, -5, 770, 861],
          [932, 384, 469, 48, 0, 771, 852],
        ]
      : [
          [578, 254, 356, 59, 2, 886, 992, 632],
          [608, 238, 365, 74, 1, 886, 1001, 633],
          [647, 235, 364, 81, 1, 885, 1005],
          [694, 236, 360, 79, 2, 884, 1005],
          [735, 237, 355, 74, 4, 892, 1004],
          [797, 239, 343, 68, -2, 896, 1003],
          [822, 243, 338, 63, -3, 899, 999],
          [855, 237, 334, 63, -5, 902, 997],
          [888, 239, 329, 56, -7, 912, 1004],
          [925, 242, 327, 47, -3, 920, 1001],
        ],
    {
      ridges: 2.37,
      uv: (u, f, b, y) => {
        if (y < 684) u[1] = 684 + (y - 575) * 0.195
      },
    },
  )
  garment(
    calf,
    right
      ? [
          [862, 381, 464, 47, -8, 775, 861],
          [891, 379, 469, 59, -3, 769, 858],
          [920, 383, 470, 56, 3, 768, 852],
          [980, 390, 469, 56, 6, 770, 850],
          [1029, 384, 476, 53, 1, 765, 857],
          [1063, 381, 477, 56, -4, 763, 854],
          [1084, 380, 453, 51, -4, 778, 846],
          [1104, 394, 462, 47, 0, 769, 853],
          [1125, 388, 461, 47, -1, 771, 848],
          [1154, 391, 452, 44, -3, 779, 846, 1141],
          [1160, 396, 449, 42, -6, 782, 843, 1141],
        ]
      : [
          [858, 242, 331, 49, -5, 906, 997],
          [888, 239, 330, 59, -3, 912, 1002],
          [921, 245, 326, 55, 2, 918, 1001],
          [978, 239, 321, 54, 6, 914, 1000],
          [1017, 235, 326, 55, 3, 912, 1006],
          [1050, 231, 329, 56, -3, 910, 1009],
          [1074, 238, 328, 51, -2, 913, 1001],
          [1102, 247, 325, 46, 1, 916, 991],
          [1122, 240, 320, 46, 1, 915, 990],
          [1152, 251, 313, 43, 1, 921, 983, 1141],
          [1161, 254, 309, 44, 1, 921, 983, 1143],
        ],
    { ridges: 3.4, density: 3.8 },
  )
  const x0 = right ? 425 : 277,
    u0 = right ? 803 : 961
  garment(
    foot,
    [
      [1132, -27, 29, 39, -4, 1149],
      [1159, -31, 31, 47, -9, 1153],
      [1171, -34, 34, 64, -25, 1165],
      [1186, -36, 35, 82, -42, 1181],
      [1198, -37, 36, 87, -45, 1205],
      [1210, -37, 36, 87, -45, 1213],
      [1220, -35, 33, 85, -43, 1220],
      [1223, -26, 26, 77, -46, 1222],
      [1223, -3, 3, 12, -42, 1220],
    ].map(([y, l, r, h, z, u]) => [y, l + x0, r + x0, h, z, u0 + l, u0 + r, u]),
    {
      kind: 'hide',
      pad: 3,
      uv: (a, f, b, y) => {
        a[1] = clamp(y, 1159, 1218)
        a[4] = sm(0.17, -0.3, b)
      },
    },
  )
  limbs.push({ upper, lower, thigh, calf, foot, d })
}

// Raised diagonal webbing and a pendulous canvas pack.
const pack = forward(torso, [400, 398, 105])
garment(
  pack,
  [
    [389, 389, 405, 4, 101],
    [401, 379, 407, 11, 108],
    [429, 354, 409, 25, 111],
    [456, 316, 415, 42, 117],
    [476, 271, 417, 49, 121],
    [498, 236, 422, 56, 122],
    [516, 225, 423, 60, 122],
    [550, 220, 423, 63, 124],
    [571, 211, 425, 64, 121],
    [586, 209, 422, 63, 121],
    [611, 206, 408, 59, 119],
    [640, 208, 376, 50, 112],
    [661, 216, 347, 42, 105],
    [674, 243, 313, 25, 99],
    [680, 264, 288, 10, 102],
    [681, 274, 279, 2, 102],
  ],
  {
    pad: 2,
    ridges: 2.12,
    kind: 'sack',
    onlyBack: true,
    density: 2.9,
    sectors: 74,
    side: (y, m, w, f, b) => [m + w * b * 0.93, y - b * 5, 0.993 * sm(0.713, 0.23, abs(b))],
    uv: (a, f, b, y) => {
      let t = sm(0.59, 1, abs(f))
      a[0] -= f * t * min(47, (y - 386) * 0.249, abs(682 - y) * 0.61) * (0.91 - 0.5 * b)
      a[1] = min(666, y - t * 16 * b)
    },
    adjust: (v, f, b) => {
      let [x, y] = v,
        u = x + 0.32 * y
      v[2] += b * (sin(u * 0.113) * 3 + sin(u * 0.041) * 4) * sm(638, 536, y) + f * 13
    },
  },
)
let web = forward(torso, [447, 217, 73])
const pts = [
  [402, 420, 118],
  [397, 394, 109],
  [410, 346, 104],
  [423, 296, 90],
  [433, 256, 75],
  [437, 234, 53],
  [439, 226, 29],
  [440, 224, 8],
  [436, 229, -34],
  [429, 243, -59],
  [427, 277, -84],
  [388, 330, -101],
  [347, 386, -101],
  [290, 456, -81],
  [254, 515, -49],
  [238, 552, 2],
  [226, 558, 73],
]
{
  const curve = new T.CatmullRomCurve3(pts.map((p) => new V(...p))),
    v = [],
    uv = [],
    ids = [],
    extra = []
  for (let i = 0; i <= 110; i++) {
    let t = i / 110,
      P = curve.getPoint(t),
      forward = curve.getTangent(t),
      side = forward.clone().cross(new V(0, 0, -1))
    if (t < 0.55) side.set(1, t < 0.31 ? 0.23 : 0, 0)
    else side.set(1, 0.61, 0)
    side.normalize()
    for (let j = 0; j <= 6; j++) {
      let a = j / 3 - 1,
        r = P.clone().addScaledVector(side, a * 13.52)
      v.push(r.x - 447, 217 - r.y, r.z - 73 + sin((j * PI) / 6) * 0.81)
      let y = 365 - clamp(t * 2.84) * 77
      uv.push((398 + (390 - y) * 0.261 + a * 8.1) / 1254, 1 - y / 1254)
      extra.push(0, 0, 0)
      if (i && j) {
        let k = 7 * i + j
        ids.push(k - 8, k - 7, k, k, k - 1, k - 8)
      }
    }
  }
  let g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('otherUV', new T.Float32BufferAttribute(extra, 3))
  g.setAttribute('sideUV', new T.Float32BufferAttribute(extra, 3))
  g.setIndex(ids)
  g.computeVertexNormals()
  mesh(web, g, projection('sack'), 0, 0, 0, false)
}
traveller.traverse((o) => {
  if (o.isMesh) {
    o.castShadow = false
    o.receiveShadow = true
    o.layers.enable(4)
  }
})
function pose(walk, theta) {
  traveller.rotation.y = -theta
  let phase = stepCycle,
    cycle = sin(phase),
    m = cycle * walk,
    bc = sin(time * 1.65),
    speed = clamp((walkVel.length() - 2.7) / 2.35),
    dtHeight = 0
  let length = mix(212, 252, speed)
  hip.position.y = 560 - 11 * walk * cos(2 * phase) - 21 * walk - 8 * speed * walk
  hip.position.x = 3.7 + walk * 12 * sin(phase - 0.98)
  hip.rotation.y = -0.063 * m
  torso.rotation.set(
    -0.021 - 0.037 * walk - 0.085 * speed * walk,
    0.149 * m + 0.015 * sin(time * 0.827),
    -0.023 * walk * cos(phase) + 0.012,
  )
  torso.position.y = 110 + bc * 1.7
  skull.rotation.set(
    -0.034 + bc * 0.015 + 0.022 * m,
    -0.065 * m + 0.048 * sin(time * 0.494),
    -0.019 - 0.02 * m,
  )
  pack.rotation.set(0.035 + 0.049 * walk * cos(2 * phase + 0.49), 0.071 * m - 0.028, 0.041 * m - 0.016)
  pack.position.z = 105 + walk * (6 + 6 * sin(phase * 2 + 0.2))
  for (let a of limbs) {
    const { d, thigh, calf, foot, upper, lower } = a
    let ph = phase + (d < 0 ? PI : 0),
      u = ((((ph - PI * 0.5) / TAU) % 1) + 1) % 1
    let dz = (u < 0.5 ? 1 - 4 * u : -cos(2 * PI * (u - 0.5))) * length * walk,
      lift = u < 0.5 ? 0 : pow(sin(TAU * (u - 0.5)), 1.1) * (58 + 54 * speed) * walk
    let drop = clamp(hip.position.y + 6 - 77 - lift, 200, 482.92)
    let fold = Math.acos(clamp(hypot(dz, drop) / 489, 0.11, 0.99996))
    let swing = atan2(dz, drop)
    thigh.rotation.set(swing + fold, 0.03 * d, 0.009 * d)
    calf.rotation.x = -fold * 2
    foot.rotation.set(fold - swing + (u < 0.5 ? 0.033 : -0.245) * walk * sin(u * TAU), -0.04 * d, 0)
    upper.rotation.set(-d * walk * 0.43 * sin(phase - 0.22) - 0.036 * bc, 0.008, 0.003 * d + 0.058 * walk * d)
    lower.rotation.set(0.042 + 0.13 * walk * (1 - d * 0.47 * cycle), 0, 0)
    if (time - lastSnap < 1 && !cameraShow) {
      let age = time - lastSnap
      let arc = sm(0.131, 0.327, age) * sm(0.793, 0.35, age),
        windup = sm(0, 0.132, age) * sm(0.33, 0.14, age)
      if (d > 0) {
        upper.rotation.x += 1.04 * arc - 0.53 * windup
        upper.rotation.z += 0.26 * (arc + windup)
        lower.rotation.x += 0.562 * arc + 0.18 * windup
      } else {
        upper.rotation.x += 0.14 * windup - 0.34 * arc
      }
      torso.rotation.y += 0.079 * windup - 0.053 * arc
    }
  }
}

let marks = [],
  markCount = 0

// Conform each tread decal to the same height field as the powder.
const imprint = shader(
  {},
  wVert,
  globals +
    `
void main(){
 vec2 p=(vUv-.5)*2.;
 float age=noise(wp.xz*65.);
 p+=.093*(age-.4);
 float sole=length((p-vec2(.03,.27))/vec2(.565,.512));
 float heel=length((p-vec2(-.028,-.48))/vec2(.486,.32));
 float q=min(sole,heel);
 float e=1.-smoothstep(.76,1.37,q);
 float ridge=1.-smoothstep(.91,1.47,q);
 float groove=smoothstep(-.2,.35,sin(p.y*47.+abs(p.x)*4.));
 vec3 color=mix(vec3(.085,.133,.184),vec3(.34,.43,.52),age*.57+groove*.31);
 color=mix(color,vec3(.79,.89,.99),smoothstep(.83,1.12,q));
 color*=.91-.736*night;
 gl_FragColor=vec4(color,(.22*ridge+.33*e)*(.6+.7*age));
` +
    closeFrag,
  { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 },
)
function printStep(x, z, a, s) {
  if (ground(x, z) < 0.088 || onDeck(x, z)) return
  let o = marks[markCount++ % 58]
  if (!o) {
    o = mesh(world, new T.PlaneGeometry(0.2, 0.33, 4, 5), imprint, 0, 0, 0, false)
    marks.push(o)
  }
  x += cos(a) * s * 0.098
  z += sin(a) * s * 0.098
  a += s * 0.089
  let p = o.geometry.attributes.position,
    uv = o.geometry.attributes.uv
  o.position.set(x, ground(x, z), z)
  for (let i = 0; i < p.count; i++) {
    let sx = (uv.getX(i) - 0.5) * 0.2,
      sz = (0.5 - uv.getY(i)) * 0.33
    let X = sx * cos(a) - sz * sin(a),
      Z = sx * sin(a) + sz * cos(a)
    p.setXYZ(i, X, ground(x + X, z + Z) - o.position.y + 0.012, Z)
  }
  p.needsUpdate = true
  o.geometry.computeBoundingSphere()
}
for (let i = 1; i < 14; i++)
  printStep(startX - i * 0.19 + 0.15 * sin(i * 0.3), startZ + i * 0.545, 0.36, i % 2 ? 1 : -1)

// Contact shading, canvas weave and seams
const shadowMat = new T.MeshBasicMaterial({
  color: 0x0c1b28,
  map: puff,
  transparent: true,
  opacity: 0.52,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
})
let personalShade = mesh(world, new T.PlaneGeometry(0.98, 0.74), shadowMat, 0, 0, 0, false)
personalShade.rotation.x = -Math.PI / 2

function mergeSet(root, exclude = []) {
  root.updateWorldMatrix(true, true)
  let batches = new Map(),
    inv = root.matrixWorld.clone().invert()
  root.traverse((o) => {
    if (!o.isMesh || o.material.transparent || o.geometry.attributes.color || !o.castShadow) return
    for (let e = o; e !== root; e = e.parent) if (exclude.includes(e)) return
    if (!batches.has(o.material)) batches.set(o.material, [])
    batches.get(o.material).push(o)
  })
  for (let [mat, ar] of batches) {
    if (ar.length < 2) continue
    const gg = ar.map((o) => {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      g.applyMatrix4(inv.clone().multiply(o.matrixWorld))
      return g
    })
    let g = mergeGeometries(gg)
    if (!g) continue
    ar.forEach((o) => o.removeFromParent())
    mesh(root, g, mat)
    gg.forEach((o) => o.dispose())
  }
}
mergeSet(pier)
mergeSet(boat, oars)
mergeSet(camp, [sparks])
mergeSet(memory)
mergeSet(bell, chimes)
const aoPatches = []
for (let [x, z, r] of obstacles) {
  let center = ground(x, z)
  if (r > 1.25) continue
  let s = clamp(r * 6.8, 1.6, 4.1),
    pg = new T.PlaneGeometry(s, s, 6, 6)
  pg.rotateX(-PI / 2)
  pg.translate(x, 0, z)
  let p = pg.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + 0.007)
  aoPatches.push(pg)
}
let aoPatchMat = shadowMat.clone()
aoPatchMat.opacity = 0.38
mesh(world, mergeGeometries(aoPatches), aoPatchMat, 0, 0, 0, false)
function contact() {
  let p = traveller.position,
    x = p.x,
    z = p.z
  personalShade.visible = traveller.visible
  personalShade.position.set(x, foundation(x, z) + 0.025, z)
  let n = new V(
    foundation(x - 0.17, z) - foundation(x + 0.17, z),
    0.34,
    foundation(x, z - 0.17) - foundation(x, z + 0.17),
  ).normalize()
  personalShade.quaternion.setFromUnitVectors(new V(0, 0, 1), n)
}

// Moving light and physical sound cues
const sc = new T.DirectionalLight(0xf4c982, 0.85)
sc.position.set(-15, 6, -8)
world.add(sc)
const outlines = {
  day: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/><path d="M17 2v6m-3-3h6"/>',
  snow: '<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M9 4l3 3 3-3M9 20l3-3 3 3M3.5 10.4 7.6 9.5l-.8-4M20.5 13.6l-4.1.9.8 4M6.8 18.5l.8-4-4.1-.9M17.2 5.5l-.8 4 4.1.9"/>',
  speaker: '<path d="M4 9h3l5-4v14l-5-4H4zM16 8q4 4 0 8M18.5 5q7 7 0 14"/>',
  mute: '<path d="M4 9h3l5-4v14l-5-4H4zM16 10l5 5m-5 0 5-5"/>',
  camera:
    '<rect x="2" y="6" width="20" height="14" rx="3"/><path d="M8 6l1.5-3h5L16 6"/><circle cx="12" cy="13" r="4"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.4 9a2.65 2.65 0 1 1 4.22 2.23C12.5 12 12 12.46 12 14m0 3v.12"/>',
}
function icon(id, name) {
  $(id).innerHTML = '<svg viewBox="0 0 24 24">' + outlines[name] + '</svg>'
}
for (let [id, svg] of Object.entries({
  dayBtn: 'day',
  snowBtn: 'snow',
  audioBtn: 'mute',
  screenshot: 'camera',
  fullBtn: 'full',
  helpBtn: 'help',
}))
  icon('#' + id, svg)
let toastTimer
function toast(s, d = 2300) {
  clearTimeout(toastTimer)
  $('#hint').textContent = s
  $('#hint').classList.add('visible')
  toastTimer = setTimeout(() => $('#hint').classList.remove('visible'), d)
}
let ctx,
  mixBus,
  breeze,
  waveBus,
  fireBus,
  noiseBuffer,
  soundOn = false,
  chosenAudio = false
function initAudio() {
  if (ctx) return
  ctx = new AudioContext()
  mixBus = ctx.createGain()
  mixBus.connect(ctx.destination)
  mixBus.gain.value = 0
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  let a = noiseBuffer.getChannelData(0)
  for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
  breeze = hiss(315, 0.13)
  waveBus = hiss(1570, 0.026)
  fireBus = hiss(4210, 0.012)
}
function hiss(f, v, s = 0, len = 0) {
  if (!ctx || ctx.state === 'closed') return
  let a = ctx.createBufferSource(),
    b = ctx.createBiquadFilter(),
    g = ctx.createGain()
  a.buffer = noiseBuffer
  a.loop = true
  b.type = 'bandpass'
  b.Q.value = 0.82
  b.frequency.value = f
  g.gain.value = v
  a.connect(b)
  b.connect(g)
  g.connect(mixBus)
  let at = ctx.currentTime + s
  if (len) {
    g.gain.setValueAtTime(0.0001, at)
    g.gain.linearRampToValueAtTime(v, at + 0.014)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  }
  a.start(at, Math.random() * 2.4)
  if (len) a.stop(at + len + 0.02)
  return g.gain
}
function tone(f, d, v, s = 0, f2 = f) {
  if (!ctx || !soundOn) return
  const o = ctx.createOscillator(),
    g = ctx.createGain(),
    b = ctx.currentTime + s
  o.frequency.setValueAtTime(f, b)
  o.frequency.exponentialRampToValueAtTime(f2, b + d)
  g.gain.setValueAtTime(0.0001, b)
  g.gain.exponentialRampToValueAtTime(v, b + 0.013)
  g.gain.exponentialRampToValueAtTime(0.0001, b + d)
  o.connect(g)
  g.connect(mixBus)
  o.start(b)
  o.stop(b + d + 0.05)
}
function chime() {
  for (let [i, f] of [587.33, 880, 1174.66, 1318.51, 987.77, 783.99, 659.26].entries()) {
    tone(f, 3.8, 0.087, i * 0.137)
    tone(f * 2.016, 1.43, 0.019, i * 0.137)
    tone(f * 4.003, 0.32, 0.009, i * 0.137)
  }
}
function sound(on) {
  if (on) {
    initAudio()
    ctx.resume().catch(() => {})
  }
  soundOn = on
  icon('#audioBtn', on ? 'speaker' : 'mute')
  if (ctx) mixBus.gain.setTargetAtTime(on ? 0.72 : 0, ctx.currentTime, 0.1)
}
let nextSong = 1,
  nextStep = 0,
  lastSnap = -30
function soundWorld(p) {
  if (!ctx || !soundOn) return
  const a = ctx.currentTime
  breeze.setTargetAtTime(
    (0.114 + 0.034 * sin(time * 1.7) + 0.018 * cos(time * 0.71)) * (1 + snowfall),
    a,
    0.3,
  )
  waveBus.setTargetAtTime(0.042 * exp(-0.2 * abs(shore(p.x, p.z))) * (0.8 + 0.24 * sin(time * 3.2)), a, 0.15)
  let near = lit ? exp(-0.39 * hypot(p.x - fireX, p.z - fireZ)) : 0
  fireBus.setTargetAtTime(0.058 * near, a, 0.1)
  if (near > 0.045 && rand() < 0.061) hiss(2100, near * 0.24, 0, 0.077)
  if (time > nextSong) {
    nextSong = time + R(9, 21)
    if (night < 0.55) {
      tone(2130, 0.28, 0.014, 0, 2770)
      tone(2930, 0.15, 0.01, 0.233, 2230)
      tone(2450, 0.25, 0.011, 0.54, 2190)
    } else {
      tone(196, 4, 0.027)
      tone(293.66, 4, 0.018, 0.56)
      tone(440, 4, 0.012, 1.14)
    }
  }
}
let player = st.clone(),
  yaw = initialYaw,
  pitch = initialPitch,
  personYaw = initialYaw,
  mode = 0,
  lastMode = 0,
  distance = initialD,
  firstFov = 63,
  film = false,
  panel = '',
  action = '',
  duck = false,
  move = 0,
  vy = 0
let keys = new Set(),
  joyX = 0,
  joyY = 0,
  up = false,
  down = false,
  walkVel = new V(),
  sample = 0,
  lastPos = new V(400, 0, 0),
  prevCam = 0
player.y = foundation(player.x, player.z)
function near(x, z) {
  return hypot(player.x - x, player.z - z)
}
function describe() {
  if (cameraShow) return
  let title = riding ? '舟行' : mode === 2 ? '飞行' : mode === 1 ? '第一人称' : '跟拍'
  let where = riding
    ? '镜湖'
    : near(fireX, fireZ) < 7
      ? '松林营火'
      : near(bellX, bellZ) < 7
        ? '听风台'
        : near(photoX, photoZ) < 2.8
          ? '旧相机'
          : near(pierX + 2, pierZ) < 7
            ? '木栈桥'
            : player.y > 13
              ? '山谷上空'
              : shore(player.x, player.z) < -0.7
                ? '镜湖'
                : shore(player.x, player.z) > 10
                  ? '霜林'
                  : '湖畔雪径'
  let str = where + '  ·  ' + title
  if ($('#place').textContent !== str) $('#place').textContent = str
  let act = ''
  if (riding) act = landing() ? '下船上岸' : '返回码头'
  else if (mode !== 2) {
    if (near(boat.position.x, boat.position.z) < 4.58) act = '登上木船'
    else if (near(fireX, fireZ) < 3.5) act = lit ? '熄灭营火' : '点亮营火'
    else if (near(photoX, photoZ) < 3) act = '重映《等山醒来》'
    else if (near(bellX, bellZ) < 3.5) act = '轻敲风铃'
    else if (shore(player.x, player.z) < 5.9) act = '投一颗石子'
  }
  if (action !== act) {
    action = act
    $('#context').hidden = !action
    $('#context span').textContent = action
  }
}
function updateUi() {
  $('#flyLabel').textContent = $('#mobF').textContent = mode === 2 ? '降落' : '飞行'
  $('#moveLabel').textContent = riding ? '划船' : mode === 2 ? '移动 · 空格升 / Q 降' : '移动'
  $('#up').hidden = $('#down').hidden = mode !== 2
}
function clearKeys() {
  keys.clear()
  joyX = joyY = 0
  up = down = false
  walkVel.set(0, 0, 0)
  $('#nub').style.transform = ''
}
const routes = [
  ['湖畔雪径', '回到片中的起点', startX, startZ, initialYaw, initialPitch],
  ['旧相机', '回看 15 秒短片', photoX + 1.14, photoZ + 1.64, -0.61, -0.22],
  ['木栈桥', '登船游湖', pierX + 3.8, pierZ - 0.1, 2.55, -0.28],
  ['松林营火', '围火听雪', fireX + 2.98, fireZ - 1.63, -2.08, -0.27],
  ['听风台', '敲响铜铃', bellX + 2.28, bellZ + 1.57, -0.99, 0.029],
  ['雪山之上', '自由飞行', -3, 27, 0.51, -0.326],
]
function resetBoat() {
  riding = false
  boat.position.set(homeX, 0, homeZ)
  boatYaw = PI * 0.5
  boatSpeed = 0
}
function goto(i) {
  closePanel()
  resetBoat()
  let [label, _, x, z, ya, pt] = routes[i]
  mode = i === 5 ? 2 : i === 0 ? 0 : 1
  player.set(x, mode === 2 ? 28 : foundation(x, z), z)
  pitch = pt
  yaw = personYaw = ya
  distance = initialD
  firstFov = 63
  move = 0
  stepCycle = 0
  vy = 0
  updateUi()
  renderer.shadowMap.needsUpdate = true
  placeCam(true)
  describe()
  toast(label, 1450)
}
function goFly() {
  if (riding) {
    toast('先按 E 上岸，再飞行')
    return
  }
  if (mode === 2) {
    let [x, z] = [player.x, player.z]
    if (shore(x, z) < 0.1 && !onDeck(x, z)) {
      let best = 1e3,
        bx = x,
        bz = z
      for (let i = 0; i < 90; i++)
        for (let d = 1; d < best && d < 92; d++) {
          let x0 = x + sin((i * TAU) / 90) * d,
            z0 = z + cos((i * TAU) / 90) * d
          if (shore(x0, z0) > 1.05) {
            best = d
            bx = x0
            bz = z0
            break
          }
        }
      x = bx
      z = bz
    }
    player.set(x, foundation(x, z), z)
    mode = lastMode
    pitch = clamp(pitch, -0.31, 0.22)
    personYaw = yaw
    toast('已落在雪岸')
  } else {
    lastMode = mode
    mode = 2
    player.copy(cam.position)
    player.y += 3.25
    toast(mobile ? '用上升、下降调节高度' : '自由飞行  ·  空格上升，Q 下降，Shift 加速', 3900)
  }
  clearKeys()
  updateUi()
}
function switchCam() {
  if (mode === 2) {
    goFly()
    return
  }
  mode = mode === 0 ? 1 : 0
  pitch = mode === 1 ? -0.12 : -0.115
  toast(mode ? '第一人称' : '第三人称跟拍')
}
function landing() {
  if (hypot(boat.position.x - homeX, boat.position.z - homeZ) < 3.82) return [homeX, pierZ]
  for (let i = 0; i < 28; i++)
    for (let d of [1.64, 2.5, 3.4, 4.15]) {
      const x = player.x + d * sin((i * TAU) / 28),
        z = player.z + d * cos((i * TAU) / 28)
      if (shore(x, z) > 0.66) return [x, z]
    }
  return null
}
function interact() {
  if (!action) return
  if (riding) {
    let pos = landing()
    if (!pos) {
      resetBoat()
      pos = [homeX, pierZ]
      toast('已回到木栈桥')
    } else {
      riding = false
      boatSpeed = 0
      toast('已上岸')
    }
    player.set(pos[0], foundation(...pos), pos[1])
    pitch = -0.16
  } else if (action === '登上木船') {
    riding = true
    player.copy(boat.position)
    yaw = boatYaw
    pitch = -0.2
    toast('W / S 进退  ·  A / D 转向  ·  E 上岸', 4300)
  } else if (action.includes('营火')) {
    lit = !lit
    hiss(989, 0.2, 0, 0.74)
    toast(lit ? '营火亮了' : '火光渐熄')
  } else if (action.includes('风铃')) {
    ringStart = time
    chime()
  } else if (action.includes('重映')) openPanel('roll')
  else {
    let b = atan2(CX - player.x, player.z - CZ)
    if (shore(player.x + sin(yaw) * 14, player.z - cos(yaw) * 14) < -0.3) b = yaw
    else {
      yaw = b
      pitch = -0.17
    }
    toss(player.x + sin(b) * 12, player.z - cos(b) * 12)
  }
  updateUi()
  clearKeys()
  describe()
}
let at = 0,
  thrown = []
const pebbleGeo = new T.DodecahedronGeometry(0.071)
function splash(x, z, level = 1) {
  splashes[at++ % 6].set(x, z, time)
  hiss(2260, 0.21 * level, 0, 0.37)
  tone(450, 0.14, 0.13 * level, 0, 118)
  tone(624, 0.14, 0.077 * level, 0.062, 930)
}
function toss(x, z) {
  if (time - lastSnap < 0.26) return
  lastSnap = time
  let a =
      mode === 0 && !riding
        ? player
            .clone()
            .add(
              new V(
                0.329 * cos(personYaw) + 0.318 * sin(personYaw),
                1.225,
                0.329 * sin(personYaw) - 0.318 * cos(personYaw),
              ),
            )
        : cam.position.clone().add(new V(0.19, -0.23, 0)),
    b = new V(x, 0.01, z),
    obj = mesh(world, pebbleGeo, granite, 0, 0, 0, false)
  obj.visible = false
  thrown.push({
    a,
    b,
    obj,
    t: time + (mode === 0 && !riding ? 0.29 : 0),
    d: clamp(a.distanceTo(b) * 0.053, 0.43, 1.4),
  })
  hiss(1149, 0.056, 0, 0.22)
}
function animThrows() {
  for (let i = thrown.length - 1; i >= 0; i--) {
    let { a, b, obj, t, d } = thrown[i],
      f = clamp((time - t) / d)
    if (f <= 0) continue
    obj.visible = true
    obj.position.lerpVectors(a, b, f)
    obj.position.y += 4.91 * d * d * f * (1 - f)
    if (f === 1) {
      splash(b.x, b.z)
      world.remove(obj)
      thrown.splice(i, 1)
    }
  }
}
function key(id) {
  return Number(keys.has(id))
}
function good(x, z) {
  if (!onDeck(x, z) && shore(x, z) < 0.24) return false
  if (hypot(x - CX, z - CZ) > 132) return false
  for (const [xx, zz, r] of obstacles)
    if (hypot(x - xx, z - zz) < r + 0.1 && hypot(player.x - xx, player.z - zz) >= r + 0.1) return false
  return true
}
function tick() {
  let f = key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown') - joyY,
    l = key('KeyD') - key('KeyA') + joyX
  const boost = key('ShiftLeft') || key('ShiftRight'),
    speed = mode === 2 ? (boost ? 25 : 10) : boost ? 5.15 : 2.7
  if (!riding) yaw += dt * 1.57 * (key('ArrowRight') - key('ArrowLeft'))
  let heading = yaw
  if (riding) {
    let v = dt * 1.14 * (l + key('ArrowRight') - key('ArrowLeft'))
    boatYaw += v
    yaw += v
    boatSpeed = mix(boatSpeed, clamp(f, -1, 1) * 5.15, 1 - exp(-dt * 2.45))
    let x = boat.position.x + sin(boatYaw) * boatSpeed * dt,
      z = boat.position.z - cos(boatYaw) * boatSpeed * dt
    if (shore(x, z) < -1.32 && !(abs(z - pierZ) < 1.92 && x < pierX + 7)) {
      boat.position.x = x
      boat.position.z = z
    } else boatSpeed = 0
    player.copy(boat.position)
    stepCycle += dt * (0.56 + abs(boatSpeed) * 0.53)
    if (abs(boatSpeed) > 1.15 && nextStep < time) {
      splash(player.x - 0.85 * sin(boatYaw), player.z + 0.85 * cos(boatYaw), 0.23)
      nextStep = time + 0.63
    }
    move = 0
  } else {
    let n = new V(sin(heading) * f + cos(heading) * l, 0, -cos(heading) * f + sin(heading) * l)
    if (mode === 2) {
      n.y = key('Space') + Number(up) - (key('KeyQ') + key('ControlLeft') + Number(down))
      n.y += sin(pitch) * f
    }
    if (n.length() > 1) n.normalize()
    n.multiplyScalar(speed)
    walkVel.lerp(n, 1 - exp(-dt * 10))
    let x = player.x + walkVel.x * dt,
      z = player.z + walkVel.z * dt
    if (mode === 2) {
      let m = min(1, 135 / (hypot(x - CX, z - CZ) || 1))
      x = CX + (x - CX) * m
      z = CZ + (z - CZ) * m
      player.set(x, clamp(player.y + walkVel.y * dt, max(0.42, foundation(x, z) + 0.83), 91), z)
    } else {
      let xo = player.x,
        zo = player.z
      if (!onDeck(x, z) && shore(x, z) < 0.24 && shore(xo, zo) > 0.05) {
        let gx = shore(xo + 0.35, zo) - shore(xo - 0.35, zo),
          gz = shore(xo, zo + 0.35) - shore(xo, zo - 0.35)
        let norm = hypot(gx, gz) || 1
        gx /= norm
        gz /= norm
        let dep = (x - xo) * gx + (z - zo) * gz
        if (dep < 0) {
          x -= gx * (dep - 0.002)
          z -= gz * (dep - 0.002)
        }
      }
      if (good(x, zo)) player.x = x
      if (good(player.x, z)) player.z = z
      player.y = mix(player.y, foundation(player.x, player.z), 1 - exp(-dt * 21))
      const dx = player.x - xo,
        dz = player.z - zo,
        dist = hypot(dx, dz)
      move = mix(move, min(1, dist / (dt * 2.1)), 1 - exp(-dt * 9.2))
      if (dist > 0.0003) {
        let turn = atan2(dx, -dz) - personYaw
        personYaw += atan2(sin(turn), cos(turn)) * (1 - exp(-dt * 11))
        stepCycle += dist * (boost ? 3.19 : 4.41)
        if (lastPos.distanceTo(player) > (boost ? 0.923 : 0.705)) {
          if (!onDeck(player.x, player.z)) {
            printStep(player.x, player.z, personYaw, sample % 2 ? 1 : -1)
            hiss(624, 0.134, 0, 0.21)
            hiss(2618, 0.048, 0.032, 0.138)
          } else {
            tone(146, 0.15, 0.071, 0, 67)
            hiss(396, 0.084, 0, 0.15)
          }
          sample++
          lastPos.copy(player)
        }
      }
    }
  }
}
function placeCam(jump = false) {
  traveller.visible = mode === 0 && !riding
  if (traveller.visible) {
    traveller.position.copy(player)
    pose(move, personYaw)
  }
  let target = new V()
  if (mode === 2) target.copy(player)
  else if (mode === 1)
    target.copy(player).add(new V(0, riding ? 1.25 : 1.628 + 0.021 * sin(2 * stepCycle) * move, 0))
  else {
    let d = riding ? distance + 1.36 : distance,
      side = riding ? 0 : (cam.aspect < 0.91 ? 0.19 : 0.573) * clamp(distance / 3.55, 0.45, 1.8)
    let aim = player.clone().add(new V(0, riding ? 1.03 : 1.414, 0))
    let dx = -sin(yaw) * cos(pitch) * d + cos(yaw) * side,
      dz = cos(yaw) * cos(pitch) * d + sin(yaw) * side
    let margin = 1
    for (let [x, z, r] of obstacles) {
      let a = ((x - player.x) * dx + (z - player.z) * dz) / (dx * dx + dz * dz)
      if (a > 0.17 && a < 1.19 && hypot(x - player.x - dx * a, z - player.z - dz * a) < r + 0.34)
        margin = min(margin, max(0.17, a - 0.18))
    }
    if (jump || margin < prevCam) prevCam = margin
    else prevCam = mix(prevCam, margin, 1 - exp(-dt * 5))
    target.copy(aim).add(new V(dx * prevCam, -sin(pitch) * d * prevCam, dz * prevCam))
    target.y = max(target.y, 0.26, foundation(target.x, target.z) + 0.36)
    if (prevCam * d < 1) traveller.visible = false
  }
  cam.position.copy(target)
  cam.rotation.set(pitch, -yaw, 0, 'YXZ')
  let v = mode === 0 ? (riding ? 54 : 46) : firstFov
  if (cam.aspect < 0.95) v += min(19, 19 * (1 / cam.aspect - 1))
  if (cam.fov !== v) {
    cam.fov = v
    cam.updateProjectionMatrix()
  }
}

const mC = $('#map').getContext('2d'),
  hand = $('#compass').getContext('2d')
function compass() {
  let d = (yaw * 180) / PI
  hand.clearRect(0, 0, 404, 106)
  hand.lineWidth = 2
  hand.font = '500 19px -apple-system, sans-serif'
  hand.textAlign = 'center'
  for (let k = floor(d / 5) - 11; k <= floor(d / 5) + 11; k++) {
    let x = 202 + (5 * k - d) * 4.7
    hand.fillStyle = '#fffcf1cc'
    hand.fillRect(x, 45, 1.75, k % 3 ? 6 : 12)
    if (k % 9 === 0)
      hand.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(((k / 9) % 8) + 8) % 8], x, 34)
  }
  hand.fillStyle = '#ffda91'
  hand.beginPath()
  hand.moveTo(202, 57)
  hand.lineTo(195, 71)
  hand.lineTo(209, 71)
  hand.fill()
}
function atlas() {
  const c = mC,
    pr = (x, z) => [(x - CX) * 4.3 + 500, (z - CZ) * 4.3 + 295]
  c.fillStyle = '#354a50'
  c.fillRect(0, 0, 1000, 590)
  let r2 = 351,
    r = () => (r2 = (r2 * 16807) % 2147483647) / 2147483647
  for (let j = 0; j < 3100; j++) {
    let x = r() * 1000,
      y = r() * 590
    c.fillStyle = r() < 0.4 ? '#b3c6af26' : '#192f3536'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - 5, y + 11)
    c.lineTo(x + 5, y + 11)
    c.fill()
  }
  for (let ring of [16, 10, 5, 0, -5, -11, -18]) {
    c.beginPath()
    for (let i = 0; i <= 320; i++) {
      let a = (i * TAU) / 320,
        dx = cos(a) * 36,
        dz = sin(a) * 55,
        L = 0,
        H = 2
      for (let j = 0; j < 14; j++) {
        let u = (L + H) / 2
        if (shore(CX + u * dx, CZ + u * dz) > ring) H = u
        else L = u
      }
      let p = pr(CX + dx * L, CZ + dz * L)
      if (i) c.lineTo(...p)
      else c.moveTo(...p)
    }
    c.closePath()
    if (!ring) {
      c.fillStyle = '#102e3c'
      c.fill()
    }
    c.strokeStyle = ring ? '#c6dfda35' : '#d2e1d2ab'
    c.lineWidth = ring ? 1.6 : 3
    c.stroke()
  }
  c.font = '27px Songti SC,serif'
  c.fillStyle = '#d4e8e550'
  c.fillText('镜   湖', 457, 285)
  c.fillStyle = '#d6e1dc'
  c.font = '22px Georgia'
  c.fillText('N', 914, 78)
  c.fillRect(921, 95, 2, 53)
  c.textAlign = 'left'
  for (let [i, [label, _, x, z]] of routes.entries()) {
    let [px, py] = pr(x, z),
      ty = [499, 423, 330, 556, 275, 90][i],
      tx = i === 5 ? 754 : 40,
      ex = i === 5 ? 739 : 216
    c.strokeStyle = '#d9d7bd9f'
    c.lineWidth = 1.9
    c.beginPath()
    c.moveTo(px, py)
    c.lineTo(i === 5 ? 686 : 285, ty)
    c.lineTo(ex, ty)
    c.stroke()
    c.fillStyle = '#efd5a4'
    c.beginPath()
    c.arc(px, py, 6, 0, TAU)
    c.fill()
    c.font = '26px Songti SC,serif'
    c.fillText(i + 1 + '  ' + label, tx, ty + 9)
  }
  let [a, b] = pr(player.x, player.z)
  c.save()
  c.translate(clamp(a, 16, 984), clamp(b, 16, 574))
  c.rotate(yaw)
  c.beginPath()
  c.moveTo(0, -21)
  c.lineTo(14, 17)
  c.lineTo(0, 11)
  c.lineTo(-14, 17)
  c.closePath()
  c.fillStyle = '#ffc066'
  c.fill()
  c.lineWidth = 3
  c.strokeStyle = '#232e3a'
  c.stroke()
  c.restore()
}
for (let [i, [name, detail]] of routes.entries()) {
  let b = document.createElement('button')
  b.className = 'trip'
  b.innerHTML = '<b>0' + (i + 1) + '</b>' + name + '<small>' + detail + '　↗</small>'
  b.onclick = () => goto(i)
  $('#dest').append(b)
}
function closePanel() {
  if (film) {
    $('#movie').pause()
    film = false
    if (ctx && soundOn) mixBus.gain.setTargetAtTime(0.72, ctx.currentTime, 0.17)
  }
  $('#veil').hidden = true
  panel = ''
  clearKeys()
  canvas.focus()
}
function openPanel(k) {
  if (k === panel) {
    closePanel()
    return
  }
  closePanel()
  document.body.classList.remove('clear')
  panel = k
  $('#veil').hidden = false
  for (let id of ['atlas', 'help', 'roll']) $('#' + id).hidden = id !== k
  if (k === 'atlas') atlas()
  if (k === 'roll') {
    film = true
    if (ctx) mixBus.gain.setTargetAtTime(0, ctx.currentTime, 0.06)
    let v = $('#movie')
    if (!v.src) v.src = ART.memory
    v.currentTime = 0
    v.play().catch(() => {})
  }
}
function photo() {
  present()
  canvas.toBlob((b) => {
    let a = document.createElement('a')
    a.download = '等山醒来-' + Date.now() + '.png'
    a.href = URL.createObjectURL(b)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }, 'image/png')
  toast('已拍摄 · 照片不包含界面')
  hiss(2872, 0.088, 0, 0.09)
}
function changeHour() {
  nightGoal = nightGoal ? 0 : 1
  icon('#dayBtn', nightGoal ? 'moon' : 'day')
  toast(nightGoal ? '入夜 · 极光初现' : '晨光 · 雪峰渐明')
}
function changeSnow() {
  weather = (weather + 1) % 3
  $('#snowBtn').style.color = weather ? '#fad197' : ''
  toast(['晴朗', '细雪', '风雪'][weather])
}
function changeSound() {
  chosenAudio = true
  sound(!soundOn)
  toast(soundOn ? '已开启环境音' : '声音已关闭')
}
function unlock() {
  if (!chosenAudio && !soundOn) sound(true)
}
const commands = {
  KeyC: beginShow,
  KeyV: switchCam,
  KeyF: goFly,
  KeyE: interact,
  KeyT: changeHour,
  KeyG: changeSnow,
  KeyP: photo,
  KeyB: changeSound,
  KeyH: () => openPanel('help'),
  KeyM: () => openPanel('atlas'),
  KeyR: () => goto(0),
  KeyU: () => document.body.classList.toggle('clear'),
}
for (let [el, code] of Object.entries({
  persp: 'V',
  flyBtn: 'F',
  mobF: 'F',
  mobV: 'V',
  homeBtn: 'R',
  context: 'E',
  watch: 'C',
  mapBtn: 'M',
  tourBtn: 'C',
  dayBtn: 'T',
  snowBtn: 'G',
  helpBtn: 'H',
  audioBtn: 'B',
  screenshot: 'P',
})) {
  $('#' + el).onclick = (ev) => {
    if (code !== 'B') unlock()
    commands['Key' + code]()
    ev.currentTarget.blur()
  }
}
$('#fullBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (e) {
    toast('可用浏览器的全屏菜单进入全屏')
  }
}
document.querySelectorAll('.close').forEach((b) => (b.onclick = closePanel))
$('#veil').onclick = (e) => {
  if (e.target === $('#veil')) closePanel()
}
addEventListener('keydown', (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('#boot').style.opacity !== '0') return
  if (cameraShow) {
    if (e.code === 'KeyP') photo()
    else endShow()
    return
  }
  if (e.code === 'Escape') {
    document.body.classList.remove('clear')
    closePanel()
    return
  }
  if (panel) {
    if ((panel === 'atlas' && e.code === 'KeyM') || (panel === 'help' && e.code === 'KeyH')) closePanel()
    else if (panel === 'atlas' && /[1-6]/.test(e.key)) goto(Number(e.key) - 1)
    return
  }
  if (e.code !== 'KeyB') unlock()
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
  if (e.repeat) return
  if (commands[e.code]) commands[e.code]()
  else if (/^Digit[1-6]$/.test(e.code)) goto(Number(e.key) - 1)
  else keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  clearKeys()
  pointers.clear()
  if (ctx) mixBus.gain.setTargetAtTime(0, ctx.currentTime, 0.07)
})
addEventListener('focus', () => {
  if (ctx && soundOn && !film) mixBus.gain.setTargetAtTime(0.72, ctx.currentTime, 0.1)
})
function zoom(y) {
  distance = clamp(distance + y * 0.005, 2.05, 8)
  firstFov = clamp(firstFov + y * 0.041, 32, 84)
}
canvas.addEventListener(
  'wheel',
  (e) => {
    zoom(e.deltaY)
    e.preventDefault()
  },
  { passive: false },
)
const pointers = new Map()
canvas.addEventListener('pointerdown', (e) => {
  if (cameraShow) {
    endShow()
    return
  }
  unlock()
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, m: 0 })
})
canvas.addEventListener('pointermove', (e) => {
  let a = pointers.get(e.pointerId)
  if (!a) return
  let dx = e.clientX - a.x,
    dy = e.clientY - a.y
  a.m += abs(dx) + abs(dy)
  if (pointers.size === 1) {
    yaw += dx * (mobile ? 0.0054 : 0.0039)
    pitch = clamp(pitch - dy * 0.0034, mode === 0 ? -1.18 : -1.54, mode === 0 ? 0.72 : 1.53)
  } else {
    let b = [...pointers.values()].find((p) => p !== a)
    b.m = 20
    a.m = 20
    zoom((hypot(b.x - a.x, b.y - a.y) - hypot(b.x - e.clientX, b.y - e.clientY)) * 2.3)
  }
  a.x = e.clientX
  a.y = e.clientY
})
canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId))
canvas.addEventListener('pointerup', (e) => {
  let a = pointers.get(e.pointerId)
  pointers.delete(e.pointerId)
  if (!a || a.m > 6) return
  let ray = new T.Raycaster()
  ray.setFromCamera(new T.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), cam)
  let v = ray.ray.intersectPlane(new T.Plane(new V(0, 1, 0), 0), new V())
  if (v && shore(v.x, v.z) < 0 && !onDeck(v.x, v.z)) toss(v.x, v.z)
  else if (action && action !== '投一颗石子') interact()
})
let joy = $('#joy')
joy.onpointerdown = (e) => {
  unlock()
  joy.setPointerCapture(e.pointerId)
  handleJoy(e)
}
function handleJoy(e) {
  if (!joy.hasPointerCapture(e.pointerId)) return
  let b = joy.getBoundingClientRect(),
    x = e.clientX - b.x - 54,
    y = e.clientY - b.y - 54,
    n = max(35, hypot(x, y))
  joyX = x / n
  joyY = y / n
  $('#nub').style.transform = 'translate(' + joyX * 34 + 'px,' + joyY * 34 + 'px)'
}
joy.onpointermove = handleJoy
joy.onlostpointercapture = () => {
  joyX = joyY = 0
  $('#nub').style.transform = ''
}
for (let id of ['up', 'down']) {
  let o = $('#' + id)
  o.onpointerdown = (e) => {
    o.setPointerCapture(e.pointerId)
    if (id === 'up') up = true
    else down = true
  }
  o.onlostpointercapture = () => {
    if (id === 'up') up = false
    else down = false
  }
}

// Broken banks of advected lake mist and a thinner inversion below the peaks.
const sunFlare = glow(world, 0, 0, 0, 81, 0xffcf9b, 0.21)
const mistPlane = shader(
  {},
  wVert,
  globals +
    `
void main(){
 vec2 q=wp.xz*vec2(.037,.036)+vec2(.01,.003)*t;
 float h=wp.y;
 float v=abs(vUv.y-.5)*2.;
 float n=fbm(q+vec2(vUv.y*.72+t*.0033,.17*vUv.y));
 float m=fbm(q*.71+vec2(.003*t+.335*n,vUv.y*2.21));
 float a=(1.-smoothstep(.06,1.,v))*smoothstep(.17,.79,n*.46+.69*m)*smoothstep(.0,.27,vUv.x)*(1.-smoothstep(.69,1.,vUv.x));
 float fade=smoothstep(12.,45.,length(wp-cameraPosition))*(1.-smoothstep(3.,14.,abs(cameraPosition.y)));
 float flare=pow(max(0.,dot(sunDir,normalize(wp-cameraPosition))),12.);
 vec3 tint=mix(vec3(.329,.387,.467),vec3(.826,.746,.638),flare*(1.-cloud));
 tint=mix(tint,vec3(.044,.075,.114),night);
 gl_FragColor=vec4(tint,fade*a*(.126+.31*cloud)*smoothstep(.14,1.78,h));
 ` +
    closeFrag,
  { transparent: true, side: T.DoubleSide, depthWrite: false },
)
for (let j = 0; j < 3; j++)
  for (let i = 0; i < 13; i++) {
    let a = (i * TAU) / 13 - 0.06 * j
    let h = [R(4.7, 8.7), R(13, 23), R(32, 85)][j],
      rad = [0.868, 1.647, 2.92][j]
    let o = mesh(
      world,
      new T.PlaneGeometry(rad * 52, h),
      mistPlane,
      CX + 38.7 * sin(a) * rad,
      [h * 0.24, 9.5, 0.323 * h + 6][j],
      CZ - 52.7 * cos(a) * rad,
      false,
    )
    o.rotation.y = -a
  }
function atmosphere() {
  sunFlare.position.copy(cam.position).addScaledVector(sunDir, 303)
  sunFlare.material.opacity = 0.216 * (1 - night) * (1 - cloud * 0.84)
}

const aviary = []
let feathers = mat(0x22272c, { side: T.DoubleSide })
for (let i = 0; i < 8; i++) {
  const g = group(),
    wings = []
  ball(g, feathers, 0.075, 0.07, 0.246)
  for (let s of [-1, 1]) {
    let b = group(g)
    const m = new T.BufferGeometry()
    m.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 0, -0.1, s * 0.37, 0.09, -0.08, s * 0.78, 0.08, 0.14, s * 0.32, 0.031, 0.121, 0, -0.04, 0.1],
        3,
      ),
    )
    m.setIndex([0, 1, 3, 0, 3, 4, 1, 2, 3])
    m.computeVertexNormals()
    mesh(b, m, feathers, 0, 0, 0, false)
    wings.push(b)
  }
  aviary.push({ g, wings })
}
function flock() {
  for (let i = 0; i < aviary.length; i++) {
    let { g, wings } = aviary[i],
      theta = time * 0.092 - i * 0.055 - 0.4,
      r = 30 + cos(i * 2) * 5
    g.position.set(22 + r * sin(theta), 11 + i * 0.41 + sin(time * 0.6 + i), -40 - r * cos(theta))
    g.rotation.y = -theta - PI * 0.5
    let lift = 0.09 + sin(time * 8 + i * 2.6) * (0.08 + 0.37 * max(0, sin(time * 0.94 + i * 0.4)))
    wings[0].rotation.z = lift
    wings[1].rotation.z = -lift
  }
}
let cameraShow = false,
  showStart = 0,
  music
function beginShow() {
  if (cameraShow) {
    endShow()
    return
  }
  unlock()
  goto(0)
  clearKeys()
  cameraShow = true
  showStart = performance.now()
  if (!music) {
    music = new Audio(ART.score)
    music.volume = 0.59
  }
  music.currentTime = 0
  if (soundOn) {
    music.play().catch(() => {})
    mixBus.gain.setTargetAtTime(0.13, ctx.currentTime, 0.24)
  }
  document.body.classList.add('filmlook')
  $('#hint').classList.remove('visible')
}
function endShow() {
  if (!cameraShow) return
  cameraShow = false
  document.body.classList.remove('filmlook')
  if (music) music.pause()
  if (soundOn) mixBus.gain.setTargetAtTime(0.72, ctx.currentTime, 0.21)
  yaw = initialYaw
  pitch = initialPitch
  player.copy(st)
  player.y = foundation(startX, startZ)
  personYaw = initialYaw
  move = 0
  placeCam(true)
  describe()
}

// Four lenses follow the established cut points in the 15 s film.
function directed(ms) {
  let k = max(0, (ms - showStart) / 1000)
  if (k >= 15) {
    endShow()
    return
  }
  let x = startX,
    z = startZ,
    a = initialYaw
  if (k >= 11) {
    let tail = clamp(k - 11, 0, 4)
    x -= 0.085 * tail
    z -= 1.13 * tail
    a = -0.075
  }
  let y = foundation(x, z)
  traveller.position.set(x, y, z)
  traveller.visible = k < 4 || k >= 7
  stepCycle = max(0, k - 11) * 4.65
  pose(sm(11, 11.27, k), a)
  let f = 42
  function dolly(A, D, side, H, tilt) {
    cam.position.set(x - D * sin(A) + side * cos(A), y + H, z + D * cos(A) + side * sin(A))
    cam.rotation.set(tilt, -A, 0, 'YXZ')
  }
  if (k < 4) {
    let d = sm(-0.94, 4.97, k)
    dolly(0.39 + 0.092 * d, 2.12 - 0.62 * d, 0.039 + 0.082 * d, 1.463 + 0.042 * d, 0.031 + 0.038 * d)
    f = 43
  } else if (k < 7) {
    let d = (k - 4) / 3
    cam.position.set(-7.299 + 0.023 * d, 0.296 - 0.046 * d, -23.15 - d * 0.41)
    cam.rotation.set(-0.147 + 0.056 * d, -0.109 - 0.027 * d, 0, 'YXZ')
    f = 17
  } else if (k < 11) {
    let d = sm(6.61, 11.23, k)
    dolly(0.537 + 0.043 * d, 1.24 + 0.31 * d, 0.282 + 0.121 * d, 1.436 + 0.26 * d, 0.106 + 0.1 * d)
    f = 28
  } else {
    let d = clamp((k - 11) * 0.25),
      u = sm(-0.23, 1.17, d)
    cam.position.set(startX + 0.97 + 1.25 * u, 2.45 + 3.86 * u, startZ + 6.17 + u * 3.22)
    cam.lookAt(x + 2.81 + 4.03 * u, 1.26 + 1.313 * u, z - 3.82 - 6.8 * u)
    f = 42.5 + u * 4.4
  }
  cam.fov = f + (cam.aspect < 1 ? 19 : 0)
  cam.updateProjectionMatrix()
}

// Scene-referred HDR lighting, depth falloff, practical light diffusion and film curve.
const fp16 = !!renderer.extensions.has('EXT_color_buffer_float')
const targetType = fp16 ? T.HalfFloatType : T.UnsignedByteType
const renderImage = new T.WebGLRenderTarget(2, 2, {
  type: targetType,
  samples: mobile ? 0 : 2,
  depthBuffer: true,
  depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType),
})
const blurBuffer = () => new T.WebGLRenderTarget(2, 2, { type: targetType, depthBuffer: false })
const bright = blurBuffer(),
  halation = blurBuffer()
let filmcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const screenVS = `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
function quad(uniforms, frag) {
  let q = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    shader(uniforms, screenVS, frag, { depthWrite: false, depthTest: false }),
  )
  q.frustumCulled = false
  return q
}
const grainPx = { value: new T.Vector2() },
  sunPt = { value: new V() },
  optics = { value: new V() },
  rx = { value: new T.Vector2() }
const blurCode = `
uniform sampler2D source;uniform vec2 p;varying vec2 v;
vec3 soft(vec2 o){
 vec3 a=texture2D(source,v+o).rgb;
 return min(a,vec3(4.));
}
void main(){
 vec3 avg=soft(vec2(0.))*.148;
 avg+=(soft(p*1.415)+soft(-p*1.415))*.233;
 avg+=(soft(p*3.36)+soft(-p*3.36))*.13;
 avg+=(soft(p*5.20)+soft(-p*5.20))*.063;
 gl_FragColor=vec4(avg,1.);
}`
let scatterX = quad({ source: { value: renderImage.texture }, p: rx }, blurCode)
let scatterY = quad({ source: { value: bright.texture }, p: rx }, blurCode)
let finish = quad(
  {
    filmImg: { value: renderImage.texture },
    depthMap: { value: renderImage.depthTexture },
    airglow: { value: halation.texture },
    grainPx,
    sunPt,
    optics,
  },
  `
uniform vec2 grainPx;uniform vec3 optics,sunPt;uniform float t,cloud,night;
uniform sampler2D filmImg,airglow,depthMap;
varying vec2 v;
float distAt(vec2 p){
 float nearC=.055,farC=2700.;
 return nearC*farC/(farC-texture2D(depthMap,p).r*(farC-nearC));
}
float grain(vec2 p){
 return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));
}
vec3 sampleFilm(vec2 p){return texture2D(filmImg,p).rgb;}
float darken(float d,vec2 delta){
 float u=distAt(v+delta),w=distAt(v-delta);
 float r=clamp(.074*d,.096,1.18);vec2 h=(vec2(d)-vec2(u,w))/r;
 vec2 b=smoothstep(.008,.41,h)*(1.-smoothstep(.45,1.82,h));
 float normal=clamp(abs(h.x+h.y)*8.,0.,1.);
 return max(b.x,b.y)*normal;
}
vec3 roll(vec3 x){
 x=max(vec3(0.),x);
 float l=dot(x,vec3(.23,.681,.089));
 vec3 s=x/(x+.32);
 vec3 floorCurve=pow(s,vec3(1.292));
 vec3 c=mix(x*1.15,floorCurve,.83);
 c=mix(c,vec3(.968),smoothstep(.69,4.5,l)*.42);
 return c;
}
void main(){
 float z=distAt(v);
 float rnd=grain(gl_FragCoord.xy+vec2(floor(t*20.),-.4));
 float dither=grain(gl_FragCoord.xy);
 vec3 raw=sampleFilm(v);
 float r=clamp(abs(1.-optics.x/max(.09,z))*optics.y,0.,optics.z);
 vec2 uvp=grainPx*min(7.,r);
 vec3 col=raw;float total=1.;
 if(r>.17){
  vec2 dir=vec2(.707,.707);
  for(int j=0;j<9;j++){
   vec2 u=v+dir*uvp*sqrt((float(j)+1.)/9.);
   float dz=distAt(u);
   float k=smoothstep(.43,1.,dz/z)*smoothstep(.08,.91,r);
   col+=sampleFilm(u)*k;total+=k;
   dir=mat2(-.73736,.67549,-.67549,-.73736)*dir;
  }
  col/=total;
 }
 if(z<29.){
  float a=dither*3.14159;
  vec2 dir=vec2(cos(a),sin(a));float oc=0.;
  for(int j=0;j<5;j++){
    vec2 delta=grainPx*dir*min(48.,.056/grainPx.y/z)*(.23+.38*float(j));
    oc+=darken(z,delta);
    dir=mat2(.309,.951,-.951,.309)*dir;
  }
  col*=1.-.081*oc*(1.-smoothstep(14.,29.,z));
 }
 vec3 glow=texture2D(airglow,v).rgb;
 vec2 center=(v-.5)*vec2(.92,1.);
 float edge=dot(center,center);
 vec2 ds=(sunPt.xy-v)*vec2(grainPx.y/grainPx.x,1.);
 float halo=1./(1.+10.*dot(ds,ds))*sunPt.z;
 float l=dot(glow,vec3(.214,.718,.068));
 col=mix(col,glow,.025+smoothstep(.1,.59,l)*.054);
 col+=max(vec3(0.),glow-.51)*vec3(.091,.067,.049);
 float morning=(1.-night)*(1.-cloud*.77);
 col+=vec3(.037,.026,.012)*morning*halo*(.19+.81*smoothstep(6.,150.,z));
 if(sunPt.z>.15&&z>5.&&morning>.01){
  vec2 ray=(sunPt.xy-v)*.053;
  float weight=0.,gain=1.;
  vec2 u=v+ray*dither;
  for(int n=0;n<12;n++){
   float vis=step(.002,min(min(u.x,u.y),1.-max(u.x,u.y)));
   vec3 haze=sampleFilm(u);
   weight+=smoothstep(.13,.62,dot(haze,vec3(.52,.41,.07)))*gain*vis;
   gain*=.932;
   u+=ray;
  }
  col+=vec3(.0086,.0046,.0019)*weight*morning*halo*smoothstep(5.,36.,z);
 }
 col*=1.-smoothstep(.062,.54,edge)*.24;
 col=roll(col*(1.032+night*.22));
 float y=dot(col,vec3(.21,.72,.07));
 col=mix(vec3(y),col,1.089-.14*night);
 col+=vec3(.0037,.006,.009)*(1.-smoothstep(.07,.42,y));
 col*=mix(vec3(.923,1.,1.093),vec3(1.05,1.005,.966),smoothstep(.042,.614,y));
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=((rnd-.5)*.013+(dither-.5)*.0045);
}`,
)
const filmSize = new T.Vector2(),
  tmpCamDir = new V()
function present() {
  renderer.getDrawingBufferSize(filmSize)
  let x = filmSize.x,
    y = filmSize.y
  if (renderImage.width !== x || renderImage.height !== y) {
    renderImage.setSize(x, y)
    bright.setSize(max(1, x >> 2), max(1, y >> 2))
    halation.setSize(max(1, x >> 2), max(1, y >> 2))
    grainPx.value.set(1 / x, 1 / y)
  }
  cam.updateMatrixWorld()
  cam.getWorldDirection(tmpCamDir)
  let dot = sunDir.dot(tmpCamDir)
  let ps = sunPt.value.copy(sunDir).multiplyScalar(330).add(cam.position).project(cam)
  ps.set(0.5 + 0.5 * ps.x, 0.5 + 0.5 * ps.y, sm(0.5, 0.93, dot))
  if (cameraShow) {
    let k = (performance.now() - showStart) / 1000
    if (k < 4)
      optics.value.set(cam.position.distanceTo(traveller.position.clone().add(new V(0, 1.33, 0))), 1.66, 3.2)
    else if (k < 7) optics.value.set(1.62 + (k - 4) * 1.44, 2.06, 5.8)
    else if (k < 11) optics.value.set(170, 0.65, 6.9)
    else optics.value.set(14, 0.57, 1.3)
  } else if (mode === 0) optics.value.set(max(1.65, distance * prevCam), 0.53, 2.55)
  else if (mode === 1) optics.value.set(riding ? 5 : 3.55, 0.54, 1.9)
  else optics.value.set(18, 0.39, 1.3)
  shadowCast()
  renderer.setRenderTarget(renderImage)
  renderer.render(world, cam)
  rx.value.set(4 / x, 0)
  renderer.setRenderTarget(bright)
  renderer.render(scatterX, filmcam)
  rx.value.set(0, 4 / y)
  renderer.setRenderTarget(halation)
  renderer.render(scatterY, filmcam)
  renderer.setRenderTarget(null)
  renderer.render(finish, filmcam)
}

let prev = 0,
  elapsed = 0,
  nFrames = 0
function frame(ms) {
  requestAnimationFrame(frame)
  if (document.hidden || panel) {
    prev = ms
    return
  }
  dt = prev ? clamp((ms - prev) * 0.001, 0.0001, 0.07) : 0.016
  time += dt
  prev = ms
  let c = 1 - exp(-dt * 1.83)
  night = mix(night, nightGoal, c)
  cloud = mix(cloud, [0.035, 0.52, 0.97][weather], c)
  snowfall = mix(snowfall, [0.006, 0.25, 1][weather], c)
  sc.intensity = (1 - night) * 0.196
  dawn.value = cameraShow
    ? sm(3.25, 4.36, (ms - showStart) * 0.001) * sm(15, 14.14, (ms - showStart) * 0.001)
    : 0
  if (cameraShow) directed(ms)
  else {
    tick()
    placeCam()
  }
  animateProps()
  contact()
  animThrows()
  flock()
  atmosphere()
  light(cam.position)
  soundWorld(player)
  if (nFrames % 3 === 0) {
    describe()
    compass()
  }
  present()
  nFrames++
  if (nFrames === 2) {
    $('#boot').style.opacity = 0
    setTimeout(() => ($('#boot').hidden = true), 920)
  }
  if (nFrames === 15) elapsed = ms
  if (nFrames === 94 && ms - elapsed > 3210 && ms - elapsed < 12600) {
    cap = max(880000, min(innerWidth * innerHeight * devicePixelRatio * devicePixelRatio, cap) * 0.74)
    resize()
  }
}
Promise.all(ready).then(
  () => {
    placeCam(true)
    light(player)
    describe()
    compass()
    requestAnimationFrame(frame)
  },
  () => {
    const status = $('#loading')
    status.textContent = '部分素材未能加载。'
    const button = document.createElement('button')
    button.textContent = '重新加载'
    button.onclick = () => location.reload()
    status.append(button)
  },
)

for (let link of document.querySelectorAll('[data-art]'))
  link.addEventListener('click', () => {
    link.href = originals[link.dataset.art] || ART[link.dataset.art]
  })
