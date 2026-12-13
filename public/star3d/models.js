// Star generals: articulated models rendered in a shared orthographic viewport.
function createCast(T){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true}),scene=new T.Scene(),camera=new T.OrthographicCamera(0,1,1,0,.1,3000)
 camera.position.z=1600
 const sun=new T.DirectionalLight(0xffefd4,2.35),rim=new T.DirectionalLight(0xc0ecff,2.7)
 sun.position.set(-4,7,5);rim.position.set(3,5,-4)
 scene.add(new T.HemisphereLight(0xfffaff,0xf5c1ad,1.68),sun,rim)
 const geometries=[new T.SphereGeometry(1,16,12),new T.BoxGeometry(),new T.CylinderGeometry(.75,1,1,12),new T.ConeGeometry(1,1,12),new T.OctahedronGeometry(1)]
 const batches=geometries.map(geo=>{
  const m=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.57}),1000)
  m.frustumCulled=false;m.count=0;scene.add(m);return m
 })
 function joint(parent,x=0,y=0,z=0){
  const p=new T.Object3D();p.position.set(x,y,z);if(parent)parent.add(p);return p
 }
 function piece(p,k,c,x,y,z,a,b,d,r=0){
  const o=joint(p,x,y,z);o.scale.set(a,b,d);o.rotation.z=r;o.kind=k;o.tint=new T.Color(c);return o
 }
 const oval=(p,c,...coords)=>piece(p,0,c,...coords),gold=0xffc34a,ink=0x23182c,black=0x151627,white=0xfff6df
 const hues=[0x33845e,0x008654,0xbd3524,0x4792de,0x446094,0xe49022,0xebc077,0x13aa9c,0x5d308c,0x3266ac,0x5354be,0xb567ef,0xbb3e22,0xb22036,0xff6737,0xff639d]
 function make(id,friend){
  const root=joint(),body=joint(root,0,1.1),head=joint(body,0,.98),limbs=[]
  const c=friend?hues[id]:[0x83bd48,0x9a56dd,0x149bbc,0x3484ff,0xe78558,0x56d5d3,0xeed038,0x854ccb,0xcb6df4,0x226981,0x8451b3,0xf82a48,0x48a568,0xfa7442,0xffc078,0x6b349f][id]
  const skin=friend?(id===1?0xde7652:id===2?0xc98859:0xffcb9a):c
  const hair=friend?([3,6,10].includes(id)?0xa1c4e3:id===5?white:id===12?0x863422:id===11?0x452558:ink):ink
  const lady=[11,14,15].includes(id),helmet=[2,3,5,6,9,10].includes(id)
  const cape=joint(body,0,.34,-.29)
  piece(cape,2,c,0,-.5,-.1,.55,1.09,.13).rotation.x=.32
  piece(body,2,c,0,-.05,0,.445,.92,.345)
  piece(body,2,gold,0,-.48,0,.46,.08,.36)
  oval(body,ink,0,-.16,0,.46,.12,.37)
  piece(body,4,gold,0,-.16,.37,.12,.12,.06)
  oval(body,c,0,.35,0,.48,.175,.42)
  oval(head,skin,0,0,0,.68,.635,.61)
  if(friend){
   oval(head,hair,0,.1,-.18,.72,.69,.57)
   oval(head,helmet?hair:id===4?white:c,0,.45,0,.72,.4,.64)
   oval(head,gold,0,.32,0,.73,.095,.65)
   piece(head,4,c,0,.33,.67,.115,.155,.065)
   if(helmet){
    piece(head,3,gold,0,.82,0,.18,.32,.17)
    oval(head,id===3?white:0xe12f42,0,.94,-.27,.125,.14,.43).rotation.x=.27
   }else if(!lady){
    piece(head,2,id===4?white:gold,0,.84,0,.26,.24,.21)
    oval(head,hair,0,.97,0,.164,.145,.14)
   }
   if([0,1,2,4,5,8,12].includes(id)){
    oval(head,hair,0,-.5,.313,.385,id===1?.56:.235,.21)
    for(const d of [-1,1])oval(head,hair,d*.125,-.255,.56,.174,.055,.05,-d*.24)
   }
  }else{
   oval(head,white,0,-.23,.39,.4,.28,.245)
   oval(head,black,0,-.17,.62,.095,.055,.046)
   piece(head,4,gold,0,.35,.52,.15,.21,.08)
   if(id%2)for(let d=-1;d<=1;d++)piece(head,3,gold,d*.24,.66,0,.14,d?.33:.54,.15,-d*.26)
  }
  for(const d of [-1,1]){
   const leg=joint(root,d*.206,.8,0),knee=joint(leg,0,-.31,0)
   oval(leg,ink,0,-.18,0,.171,.229,.176)
   oval(knee,black,0,-.31,.06,.185,.169,.245)
   piece(knee,2,gold,0,-.16,0,.168,.068,.17)
   const arm=joint(body,d*.43,.226,0),wrist=joint(arm,0,-.36,0)
   oval(arm,c,0,-.2,0,.178,.286,.18)
   oval(arm,gold,0,.025,0,.223,.15,.215)
   oval(wrist,friend?skin:c,0,-.22,0,.164,.174,.164)
   piece(wrist,2,ink,0,-.074,0,.16,.14,.17)
   limbs.push({d,leg,knee,arm,wrist})
   if(friend){
    oval(head,helmet?hair:ink,d*.6,.1,.17,.115,.323,.216,d*.18)
    oval(head,hair,d*.3,.277,.504,.285,.086,.154,d*.42)
    if(lady){
     oval(head,hair,d*.562,.49,-.09,.28,.275,.26)
     piece(head,4,gold,d*.58,.485,.197,.16,.16,.1)
     oval(head,gold,d*.638,-.24,.23,.06,.105,.06)
    }
    if(!helmet)oval(head,c,d*.15,.29,-.87,.1,.08,.47,d*.35).rotation.x=-.22
   }else{
    piece(head,3,id%3===0?white:c,d*.49,.56,0,.25,.78,.24,-d*.58)
    if(id%2)oval(body,c,d*.57,.175,-.22,.3,.56,.12,-d*.85)
   }
   oval(head,d===-1&&id===9?ink:black,d*.264,-.032,.549,.087,.137,.052)
   oval(head,white,d*.264-.02,.018,.599,.031,.039,.014)
   oval(head,ink,d*.28,.128,.56,.148,.036,.035,d*(lady?.11:.28))
   oval(head,friend?0xed8768:0xffb176,d*.399,-.165,.472,.086,.04,.027)
  }
  if(friend)oval(head,0x932d36,0,-.22,.574,.075,.023,.028)
  return {root,head,body,limbs,cape}
 }
 const models=new Map()
 function begin(w,h){
  if(renderer.domElement.width!==w*2||renderer.domElement.height!==h*2)renderer.setSize(w*2,h*2,false)
  camera.right=w;camera.top=h;camera.updateProjectionMatrix()
  for(const b of batches)b.count=0
 }
 function actor(id,friend,x,y,h,z,time,run,attack,hit,angle){
  hit=Math.max(0,Math.min(1,hit));const key=(friend?'h':'m')+id
  if(!models.has(key))models.set(key,make(id,friend))
  const {root,body,head,limbs,cape}=models.get(key),step=Math.sin(time*16),dir=friend?1:-1
  const spring=attack>0?Math.sin(Math.min(1,1-attack/.48)*Math.PI):0
  root.position.set(x+dir*h*(spring*.18-hit*.08),y+h*.034*(run?Math.abs(step):0),z)
  root.rotation.set(.11,angle??(dir*(.8+.09*run*step+spring*.29)),0,'YXZ')
  root.scale.setScalar(h/3.18)
  body.rotation.x=run*.23+spring*.48-hit*.28
  body.position.y=1.1+.035*Math.sin(time*4)
  head.rotation.y=-dir*.16+Math.sin(time*3)*.069
  head.rotation.x=-.12+.04*Math.cos(time*4)
  cape.rotation.x=run*.68+spring*.56+.09*Math.sin(time*6)
  for(const {d,leg,knee,arm,wrist} of limbs){
   leg.rotation.x=d*(run*step*.81+.12+spring*.36)
   knee.rotation.x=Math.max(0,-d*step)*run*.85
   arm.rotation.x=-d*run*step*.85-.35-(d<0?2.23:.59)*spring
   arm.rotation.z=d*(.26+.21*spring)
   wrist.rotation.x=-.6+spring*.52
  }
  root.updateMatrixWorld(true)
  root.traverse(o=>{
   if(o.kind===undefined)return
   const m=batches[o.kind],i=m.count++
   m.setMatrixAt(i,o.matrixWorld)
   m.setColorAt(i,hit>.6?o.tint.clone().lerp(new T.Color(0xffd9d0),.67):o.tint)
  })
 }
 function render(){
  for(const m of batches){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  renderer.render(scene,camera);return renderer.domElement
 }
 return {begin,actor,render}
}

