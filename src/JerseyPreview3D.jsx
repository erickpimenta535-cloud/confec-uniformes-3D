import React, { useEffect, useRef } from "react";
import * as THREE from "three";

function makeShape(kind, model) {
  const s = new THREE.Shape();
  if (kind === "shorts") {
    s.moveTo(-0.82, 0.78); s.lineTo(0.82,0.78); s.lineTo(0.92,-0.72);
    s.quadraticCurveTo(0.9,-0.86,0.72,-0.86); s.lineTo(0.18,-0.86);
    s.lineTo(0,-0.12); s.lineTo(-0.18,-0.86); s.lineTo(-0.72,-0.86);
    s.quadraticCurveTo(-0.9,-0.86,-0.92,-0.72); s.closePath();
    return s;
  }
  const basketball = /basquete|vôlei/i.test(model);
  const polo = /empresarial/i.test(model);
  s.moveTo(-0.58,1.28); s.lineTo(-1.02,1.48); s.lineTo(-1.72,0.88);
  s.lineTo(-1.43,0.18); s.lineTo(-1.08,0.38); s.lineTo(-1.08,-1.48);
  s.quadraticCurveTo(0,-1.58,1.08,-1.48); s.lineTo(1.08,0.38);
  s.lineTo(1.43,0.18); s.lineTo(1.72,0.88); s.lineTo(1.02,1.48);
  s.lineTo(0.58,1.28);
  if (basketball) { s.lineTo(0.42,0.95); s.lineTo(-0.42,0.95); }
  else if (/gola v/i.test(model)) { s.lineTo(0,0.88); }
  else { s.quadraticCurveTo(0,1.02,-0.58,1.28); }
  s.closePath();
  return s;
}

function makeTexture({image, color, title, number, kind, side}) {
  const canvas=document.createElement("canvas"); canvas.width=1024; canvas.height=1024;
  const c=canvas.getContext("2d");
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=8;
  c.fillStyle=color || "#174d38"; c.fillRect(0,0,1024,1024);
  c.globalAlpha=.12; c.strokeStyle="#fff"; c.lineWidth=3;
  for(let x=0;x<1024;x+=38){c.beginPath();c.moveTo(x,0);c.lineTo(x,1024);c.stroke();}
  c.globalAlpha=1;
  // subtle fabric shading
  const grad=c.createLinearGradient(0,0,1024,0); grad.addColorStop(0,"#00000035");grad.addColorStop(.5,"#ffffff08");grad.addColorStop(1,"#00000028");
  c.fillStyle=grad;c.fillRect(0,0,1024,1024);
  const draw=()=>{
    if(kind==="shirt"){
      c.textAlign="center"; c.fillStyle="#ffffff"; c.font="700 48px Arial";
      c.fillText((title||"SEU TIME").toUpperCase().slice(0,20),512,side==="back"?250:300);
      c.font="900 250px Arial"; c.fillText(number||"10",512,side==="back"?650:680);
      if(side==="front"){c.font="bold 42px Arial";c.fillText("✦",230,350);c.fillText("✦",794,350);}
    } else {
      c.textAlign="center";c.fillStyle="#ffffff";c.font="bold 150px Arial";c.fillText(number||"10",512,610);
    }
    if(image){
      const img=new Image();
      img.onload=()=>{const maxW=kind==="shirt"?650:620,maxH=kind==="shirt"?650:580;
        const scale=Math.min(maxW/img.width,maxH/img.height);const w=img.width*scale,h=img.height*scale;
        c.drawImage(img,(1024-w)/2,(1024-h)/2,w,h);
        // overlays are deliberately omitted when an uploaded artwork is provided.
        texture.needsUpdate=true;
      };
      img.src=image;
    } else texture.needsUpdate=true;
  };
  draw();
  return texture;
}

export default function JerseyPreview3D({color="#174d38",teamName="",number="10",model="Futebol tradicional",artwork={}}) {
  const hostRef=useRef(null);
  useEffect(()=>{
    const host=hostRef.current;if(!host)return;
    let renderer;
    try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}
    catch(e){host.innerHTML='<div class="webgl-fallback">Não foi possível iniciar o 3D. Habilite a aceleração de hardware no navegador.</div>';return;}
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setSize(host.clientWidth,host.clientHeight);
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;
    host.appendChild(renderer.domElement);
    const scene=new THREE.Scene();
    const camera=new THREE.PerspectiveCamera(34,host.clientWidth/host.clientHeight,.1,100);
    camera.position.set(0,.1,7.8);
    scene.add(new THREE.HemisphereLight(0xffffff,0x657064,2));
    const key=new THREE.DirectionalLight(0xffffff,2.8);key.position.set(-3,5,6);scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,1.5);fill.position.set(4,2,-5);scene.add(fill);
    const group=new THREE.Group();scene.add(group);
    const mats=[];
    const addPiece=(kind,y,scale=1)=>{
      const shape=makeShape(kind,model);
      const geo=new THREE.ShapeGeometry(shape,24);geo.computeBoundingBox();
      const b=geo.boundingBox, p=geo.attributes.position,uv=geo.attributes.uv;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i), yy=p.getY(i);
        uv.setXY(i,(x-b.min.x)/(b.max.x-b.min.x),(yy-b.min.y)/(b.max.y-b.min.y));
        // subtle convex cloth profile
        p.setZ(i,.12*(1-Math.pow(x/(kind==="shirt"?1.8:1),2)));
      }
      geo.computeVertexNormals();uv.needsUpdate=true;
      const frontKey=kind==="shirt"?"front":"shortFront",backKey=kind==="shirt"?"back":"shortBack";
      const frontTex=makeTexture({image:artwork[frontKey],color,title:teamName,number,kind,side:"front"});
      const backTex=makeTexture({image:artwork[backKey],color,title:teamName,number,kind,side:"back"});
      // Compensa a inversão horizontal causada pela rotação física da peça para o verso continuar legível.
      backTex.wrapS = THREE.ClampToEdgeWrapping;
      backTex.repeat.x = -1;
      backTex.offset.x = 1;
      mats.push(frontTex,backTex);
      const front=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:frontTex,roughness:.86,side:THREE.DoubleSide}));
      front.position.set(0,y,.095);front.scale.setScalar(scale);group.add(front);
      const back=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:backTex,roughness:.86,side:THREE.DoubleSide}));
      back.position.set(0,y,-.095);back.rotation.y=Math.PI;back.scale.setScalar(scale);group.add(back);
      // thin fabric edge gives visible thickness without a flat poster look
      const edge=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.12,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.025,bevelThickness:.025}),new THREE.MeshStandardMaterial({color,roughness:.9}));
      edge.position.set(0,y,-.06);edge.scale.setScalar(scale);group.add(edge);
    };
    addPiece("shirt",.65,1);
    if(!/empresarial/i.test(model)) addPiece("shorts",-1.55,.62);
    // collar ring follows selected neckline
    const collarMat=new THREE.MeshStandardMaterial({color:"#d8dfd3",roughness:.75});
    const pts=/gola v/i.test(model)
      ? [new THREE.Vector3(-.38,1.94,.19),new THREE.Vector3(0,1.62,.19),new THREE.Vector3(.38,1.94,.19)]
      : [new THREE.Vector3(-.4,1.94,.19),new THREE.Vector3(-.28,1.72,.19),new THREE.Vector3(0,1.67,.19),new THREE.Vector3(.28,1.72,.19),new THREE.Vector3(.4,1.94,.19)];
    const collar=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),32,.035,10,false),collarMat);group.add(collar);
    const floor=new THREE.Mesh(new THREE.CircleGeometry(3.1,64),new THREE.MeshBasicMaterial({color:0xe9ede5,transparent:true,opacity:.22}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-2.15;scene.add(floor);
    let down=false,px=0,py=0;
    const onDown=e=>{down=true;px=e.clientX;py=e.clientY;renderer.domElement.setPointerCapture?.(e.pointerId);};
    const onMove=e=>{if(!down)return;group.rotation.y+=(e.clientX-px)*.009;group.rotation.x=THREE.MathUtils.clamp(group.rotation.x+(e.clientY-py)*.003,-.25,.25);px=e.clientX;py=e.clientY;};
    const onUp=()=>down=false;
    const onWheel=e=>{e.preventDefault();camera.position.z=THREE.MathUtils.clamp(camera.position.z+e.deltaY*.004,5.2,10);};
    const el=renderer.domElement;
    el.addEventListener("pointerdown",onDown);el.addEventListener("pointermove",onMove);el.addEventListener("pointerup",onUp);el.addEventListener("pointercancel",onUp);el.addEventListener("wheel",onWheel,{passive:false});
    const resize=()=>{if(!host.clientWidth||!host.clientHeight)return;camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight);};
    const ro=new ResizeObserver(resize);ro.observe(host);
    let raf;const animate=()=>{raf=requestAnimationFrame(animate);renderer.render(scene,camera);};animate();
    return()=>{cancelAnimationFrame(raf);ro.disconnect();el.removeEventListener("pointerdown",onDown);el.removeEventListener("pointermove",onMove);el.removeEventListener("pointerup",onUp);el.removeEventListener("pointercancel",onUp);el.removeEventListener("wheel",onWheel);scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const mm=Array.isArray(o.material)?o.material:[o.material];mm.forEach(m=>m.dispose());}});mats.forEach(t=>t.dispose());renderer.dispose();if(el.parentNode===host)host.removeChild(el);};
  },[model,color,teamName,number,artwork]);
  return <div className="jersey-3d-host" ref={hostRef} aria-label="Uniforme 3D interativo, camisa e short"/>;
}
