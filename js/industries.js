/* Six small isometric sets. All dimensions use the same local drawing units.
   The floor, carts, steelwork, lamps and packages share a single projection. */
(() => {
  'use strict';
  const canvas = document.getElementById('trade-scene');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const controls = Array.from(document.querySelectorAll('.trades__menu button'));
  const caption = document.querySelector('.trades__plate figcaption');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || navigator.connection?.saveData;
  const red = '#ff5b6c', steel = '#8aa2c0', white = '#dcecff', warm = '#ffce95';
  const paints = {
    metal: ['#344962','#1c2c43','#122136','#91a7c4'],
    dark:  ['#172943','#101b30','#0c1629','#4c6688'],
    load:  ['#394d66','#263852','#1d2e45','#7992b5'],
    red:   ['#ae3148','#6f2034','#44182c',red],
    glass: ['#7896ae','#314a65','#243953','#b7d6ed'],
    black: ['#111d2d','#09111f','#07101c','#5a708c'],
    lamp:  [white,'#afbfd6','#81a5c8',white],
    warm:  ['#f1ca9b','#976549','#5c3e33',warm]
  };
  const point = (x,y,z) => [420 + (x-z)*.89, 320 + (x+z)*.36 - y*(selected===2 ? .83 : 1)];
  function path(points, ink, width=1, fill=null) {
    ctx.beginPath();
    points.forEach((p,i) => {
      const [x,y] = point(...p);
      if (i) ctx.lineTo(x,y); else ctx.moveTo(x,y);
    });
    if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
    if (ink) { ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.stroke(); }
  }
  function box(x,y,z,w,h,d,material='metal',width=1) {
    const [top,front,side,edge] = paints[material], X=x+w, Y=y+h, Z=z+d;
    path([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],edge,width,front);
    path([[X,y,z],[X,y,Z],[X,Y,Z],[X,Y,z]],edge,width,side);
    path([[x,Y,z],[X,Y,z],[X,Y,Z],[x,Y,Z]],edge,width,top);
  }
  function line(a,b,color=steel,width=1) { path([a,b],color,width); }
  function glow(x,y,z,r,ink=white,flatten=.82,alpha=.45) {
    const [cx,cy]=point(x,y,z);
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=alpha;
    ctx.translate(cx,cy); ctx.scale(1,flatten);
    const gradient=ctx.createRadialGradient(0,0,0,0,0,r);
    gradient.addColorStop(0,ink); gradient.addColorStop(.2,ink+'66'); gradient.addColorStop(1,ink+'00');
    ctx.fillStyle=gradient; ctx.fillRect(-r,-r,r*2,r*2);
    ctx.restore();
  }
  function bulb(x,y,z,ink=white,r=24) {
    glow(x,y,z,r,ink,.9,.64); glow(x,y,z,r*1.65,ink,.045,.62);
    const [cx,cy]=point(x,y,z);
    ctx.fillStyle=ink; ctx.beginPath(); ctx.arc(cx,cy,1.8,0,2*Math.PI); ctx.fill();
  }
  function shadow(x,z,w,d) {
    path([[x,0,z],[x+w,0,z],[x+w,0,z+d],[x,0,z+d]],null,0,'rgba(1,5,16,.62)');
  }
  function frame(x,y,z,w,h,color=steel) {
    line([x,y,z],[x+w,y+h,z],color);
    line([x+w,y,z],[x,y+h,z],color);
  }
  function wheel(x,y,z,r,a=0) {
    ctx.save();
    ctx.translate(...point(x,y,z));
    ctx.transform(.89,.36,0,-1,0,0);
    for (const [radius,surface,edge] of [[r,'#040b14',steel],[r*.74,'#1b283d','#516883'],[r*.29,'#344961',white]]) {
      ctx.beginPath(); ctx.arc(0,0,radius,0,2*Math.PI);
      ctx.fillStyle=surface; ctx.fill(); ctx.lineWidth=1; ctx.strokeStyle=edge; ctx.stroke();
    }
    ctx.rotate(a);
    for (let i=0;i<6;i++) {
      ctx.rotate(Math.PI/3);
      ctx.fillStyle=steel; ctx.fillRect(r*.46,-.8,1.7,1.6);
    }
    ctx.restore();
  }
  function crate(x,y,z,w,h,d,m='load') {
    box(x,y,z,w,h,d,m,.95);
    const ink=m==='red'?'#fa7183':steel;
    for (const u of [.2,.8]) path([[x+w*u,y,z+d],[x+w*u,y+h,z+d],[x+w*u,y+h,z]],ink,.8);
    line([x,y+h,z+d*.5],[x+w,y+h,z+d*.5],ink,.65);
    line([x+w*.32,y+h*.61,z+d],[x+w*.57,y+h*.61,z+d],white,2);
    line([x+w*.32,y+h*.46,z+d],[x+w*.5,y+h*.46,z+d],ink,1);
  }
  /* ---- People ----------------------------------------------------------------
     Jointed figures in the same projection. A pose places the pelvis, chest and
     head and the hands and feet in the figure's own frame (f forward, r right,
     u up) in body heights. Elbows and knees are solved so every limb keeps its
     length. Limbs are tapered capsules with a dark contour and a lit edge, the
     torso is a rounded shell shaded by its surface normals, and one light rim
     traces the whole silhouette so the figure reads against the dark plates. */
  const BODY = { upper:.17, fore:.19, thigh:.25, shin:.25, shoulder:.112, hip:.058 };
  const SKIN = '#c49a86', RIM = 'rgba(168,196,232,.5)', BOOT = '#1f2a3b', SHINE = '#e9f0f8';
  const KITS = {
    hivis: { shirt:'#2f4a6e', pants:'#1d2d47', vest:'#efb35d', hat:'#e9f1fb', hair:'#2b2421' },
    crew:  { shirt:'#3b5a80', pants:'#1d2d47', hat:'#ffce95', hair:'#4a3328', forearm:SKIN },
    weld:  { shirt:'#4a4f5c', pants:'#1d2d47', glove:'#a17a55', gauntlet:true, helmet:'#121d2e', hair:'#2b2421' },
    store: { shirt:'#36598a', pants:'#1d2d47', apron:'#b8394f', hair:'#2b2421' },
    till:  { shirt:'#36598a', pants:'#1d2d47', apron:'#b8394f', hair:'#6b4430', forearm:SKIN },
    driver:{ shirt:'#2c4466', pants:'#22344f', vest:'#efb35d', cap:'#b8394f', hair:'#3a2a22', forearm:SKIN }
  };
  const v3 = {
    add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
    mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k], dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
    cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
    unit:a=>{ const l=Math.hypot(a[0],a[1],a[2])||1; return [a[0]/l,a[1]/l,a[2]/l]; }
  };
  // The plates are lit from above and from +z (the box tops are lightest, +x faces
  // darkest); VIEW points from the scene toward the viewer.
  const LIGHT = v3.unit([.15,.8,.58]), VIEW = v3.unit([1,.72,1]);
  // Scales a #rrggbb colour (hex input only).
  function shade(hex,k) {
    const n=parseInt(hex.slice(1),16), c=[n>>16,(n>>8)&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*k))));
    return 'rgb('+c.join(',')+')';
  }
  let rimW=1.9;                     // light rim width, set per figure from its size
  const lit = n => .72+.42*Math.max(0,v3.dot(n,LIGHT));
  // Two-bone limb: the joint between root and target, bending toward `hint`.
  function limb(root,target,l1,l2,hint) {
    let d=v3.sub(target,root), L=Math.hypot(...d);
    const reach=l1+l2-1e-3;
    if (L>reach) { d=v3.mul(d,reach/L); L=reach; }
    const dir=v3.mul(d,1/(L||1)), along=(l1*l1-l2*l2+L*L)/(2*(L||1));
    const h=Math.sqrt(Math.max(0,l1*l1-along*along));
    const side=v3.unit(v3.sub(hint,v3.mul(dir,v3.dot(hint,dir))));
    return [v3.add(v3.add(root,v3.mul(dir,along)),v3.mul(side,h)), v3.add(root,d)];
  }
  function disc(p,r,fill,edge=RIM) {
    const [x,y]=point(...p);
    ctx.beginPath(); ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=fill; ctx.fill(); ctx.lineWidth=.9; ctx.strokeStyle=edge; ctx.stroke();
  }
  // A world point in a figure's frame, so a hand can be put on a tool or a part.
  function local(x,z,a,H,y0,p) {
    const dx=p[0]-x, dz=p[2]-z;
    return [(dx*Math.cos(a)+dz*Math.sin(a))/H,(-dx*Math.sin(a)+dz*Math.cos(a))/H,(p[1]-y0)/H];
  }
  // Tapered capsule between two screen points (external tangents of two circles).
  function capsule(a,b,ra,rb) {
    const dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy);
    ctx.beginPath();
    if (L<=Math.abs(ra-rb)+.01) { const p=ra>rb?a:b; ctx.arc(p[0],p[1],Math.max(ra,rb),0,2*Math.PI); return; }
    const t=Math.atan2(dy,dx), beta=Math.acos((ra-rb)/L);
    ctx.arc(b[0],b[1],rb,t-beta,t+beta);
    ctx.arc(a[0],a[1],ra,t+beta,t-beta+2*Math.PI);
    ctx.closePath();
  }
  // A limb as [screen point, radius] knots: rim, contour, fill, then a lit edge.
  function limbPass(knots,color,pass) {
    const n=knots.length-1;
    ctx.fillStyle=pass==='rim'?RIM:shade(color.hex,color.k*.5);
    const g=pass==='rim'?rimW:.75;
    for (let i=0;i<n;i++) { capsule(knots[i][0],knots[i+1][0],knots[i][1]+g,knots[i+1][1]+g); ctx.fill(); }
    if (pass==='rim') return;
    ctx.fillStyle=shade(color.hex,color.k);
    for (let i=0;i<n;i++) { capsule(knots[i][0],knots[i+1][0],knots[i][1],knots[i+1][1]); ctx.fill(); }
    // Lit edge: a narrow band offset toward the upper left.
    ctx.strokeStyle=shade(color.hex,color.k*1.28);
    for (let i=0;i<n;i++) {
      const [a,ra]=knots[i], [b,rb]=knots[i+1], dx=b[0]-a[0], dy=b[1]-a[1], L=Math.hypot(dx,dy)||1;
      let nx=-dy/L, ny=dx/L;
      if (nx*-.55+ny*-.83<0) { nx=-nx; ny=-ny; }
      const r=(ra+rb)/2;
      if (r<1.1) continue;
      ctx.lineWidth=r*.42;
      ctx.beginPath();
      ctx.moveTo(a[0]+nx*ra*.48+dx*.08,a[1]+ny*ra*.48+dy*.08);
      ctx.lineTo(b[0]+nx*rb*.48-dx*.08,b[1]+ny*rb*.48-dy*.08);
      ctx.stroke();
    }
  }
  // Convex hull of screen points (monotone chain), for a shell's silhouette.
  function hull(P) {
    const p=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]), cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const lo=[], up=[];
    for (const q of p) { while (lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for (let i=p.length-1;i>=0;i--) { const q=p[i]; while (up.length>1&&cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    return lo.slice(0,-1).concat(up.slice(0,-1));
  }
  function poly(P) { ctx.beginPath(); P.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.closePath(); }
  /* A rounded shell of rings {c, w, d} across the body frame (fw forward, r right).
     Cross-sections are superellipses, so the torso reads as soft, not boxy. */
  const SEG=14, ANG=Array.from({length:SEG},(_,i)=>(i+.5)*2*Math.PI/SEG);
  const spow=v=>Math.sign(v)*Math.pow(Math.abs(v),.62);
  function shell(rings,fw,r) {
    const pts=rings.map(({c,w,d})=>ANG.map(t=>[c[0]+fw[0]*d*spow(Math.cos(t))+r[0]*w*spow(Math.sin(t)),
      c[1]+fw[1]*d*spow(Math.cos(t)),c[2]+fw[2]*d*spow(Math.cos(t))+r[2]*w*spow(Math.sin(t))]));
    const faces=[];
    for (let b=0;b<pts.length-1;b++) for (let i=0;i<SEG;i++) {
      const j=(i+1)%SEG, q=[pts[b][i],pts[b][j],pts[b+1][j],pts[b+1][i]];
      let n=v3.unit(v3.cross(v3.sub(q[2],q[0]),v3.sub(q[3],q[1])));
      const mid=v3.mul(v3.add(rings[b].c,rings[b+1].c),.5), o=v3.sub(v3.mul(v3.add(q[0],q[2]),.5),mid);
      if (v3.dot(n,o)<0) n=v3.mul(n,-1);
      faces.push({q,n,b,i});
    }
    const top=rings[rings.length-1].c, cap=v3.unit(v3.sub(top,rings[rings.length-2].c));
    return { pts, faces, cap, outline:hull(pts.flat().map(p=>point(...p))) };
  }
  function shellPass(S,hex,pass) {
    if (pass==='rim') { poly(S.outline); ctx.lineWidth=rimW*2; ctx.strokeStyle=RIM; ctx.stroke(); return; }
    // A mid-tone underlay hides the hairline seams between the shaded faces.
    poly(S.outline); ctx.fillStyle=shade(hex,.86); ctx.fill();
    for (const f of S.faces) {
      if (v3.dot(f.n,VIEW)<=0) continue;
      ctx.fillStyle=shade(hex,lit(f.n));
      poly(f.q.map(p=>point(...p))); ctx.fill();
    }
    if (v3.dot(S.cap,VIEW)>0) { ctx.fillStyle=shade(hex,lit(S.cap)*1.04); poly(S.pts[S.pts.length-1].map(p=>point(...p))); ctx.fill(); }
    poly(S.outline); ctx.lineWidth=1.5; ctx.strokeStyle=shade(hex,.42); ctx.stroke();
  }
  // A band around a shell at ring parameter u, drawn on the side that faces us.
  function band(S,u,ink,w) {
    const k=Math.min(S.pts.length-2,Math.floor(u)), t=u-k, A=S.pts[k], B=S.pts[k+1];
    ctx.strokeStyle=ink; ctx.lineWidth=w;
    for (let i=0;i<SEG;i++) {
      const j=(i+1)%SEG, f=S.faces[k*SEG+i];
      if (v3.dot(f.n,VIEW)<=.05) continue;
      const p=v3.add(A[i],v3.mul(v3.sub(B[i],A[i]),t)), q=v3.add(A[j],v3.mul(v3.sub(B[j],A[j]),t));
      const [x0,y0]=point(...p), [x1,y1]=point(...q);
      ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
    }
  }
  // A seam running up a shell at angle index i (0 is the front centre line).
  function seam(S,i,ink,w,from=0,to=S.pts.length-1) {
    ctx.strokeStyle=ink; ctx.lineWidth=w;
    for (let b=from;b<to;b++) {
      const f0=S.faces[b*SEG+((i-1+SEG)%SEG)], f1=S.faces[b*SEG+i];
      if (v3.dot(f0.n,VIEW)+v3.dot(f1.n,VIEW)<=.1) continue;
      const [x0,y0]=point(...S.pts[b][i]), [x1,y1]=point(...S.pts[b+1][i]);
      ctx.beginPath(); ctx.moveTo(x0,y0); ctx.lineTo(x1,y1); ctx.stroke();
    }
  }

  function person(x,z,a,H,pose,kit,opt={}) {
    const y0=opt.y0||0, f=[Math.cos(a),0,Math.sin(a)], r=[-Math.sin(a),0,Math.cos(a)];
    rimW=Math.min(1.9,.6+H*.018);
    // A slow breath lifts the chest and head a little.
    const br=.0035*Math.sin(clock*2.1+x*.07+z*.05);
    const W=p=>[x+(p[0]*f[0]+p[1]*r[0])*H, y0+p[2]*H, z+(p[0]*f[2]+p[1]*r[2])*H];
    const pel=W(pose.pelvis), che=v3.add(W(pose.chest),[0,br*H,0]), head=v3.add(W(pose.head),[0,br*H,0]);
    const spine=v3.unit(v3.sub(che,pel)), at=(p,k)=>v3.add(p,v3.mul(spine,k*H));
    const fw=v3.unit(v3.sub(f,v3.mul(spine,v3.dot(f,spine))));
    const shoulders=[-1,1].map(s=>v3.add(at(che,-.01),v3.mul(r,s*BODY.shoulder*H)));
    const hips=[-1,1].map(s=>v3.add(pel,v3.mul(r,s*BODY.hip*H)));
    const P=p=>point(...p), R=k=>k*H*.95, hands=[], parts=[];
    const nearSide=v3.dot(r,VIEW)>=0?1:-1;
    const depth=(...ps)=>ps.reduce((s,p)=>s+v3.dot(v3.sub(p,pel),VIEW),0)/ps.length/H;
    if (opt.shadow!==false && !opt.only) {
      const fl=W(pose.feet[0]), fr=W(pose.feet[1]);
      const [sx,sy]=point((fl[0]+fr[0])/2,y0,(fl[2]+fr[2])/2);
      ctx.save(); ctx.translate(sx,sy); ctx.scale(1,.42);
      ctx.beginPath(); ctx.arc(0,0,.22*H,0,2*Math.PI); ctx.fillStyle='rgba(1,5,16,.5)'; ctx.fill(); ctx.restore();
    }
    // Arms: upper arm and forearm are ordered against the torso separately, so a
    // shoulder at the near side stays in front while a hand reaching away passes behind.
    for (const k of [0,1]) {
      const s=k?1:-1, hand=pose.hands[k], sh=shoulders[k];
      const [elbow,wrist]=limb(sh,W(hand),BODY.upper*H,BODY.fore*H,
        v3.add(v3.add(v3.mul(f,-.55),v3.mul(r,s*.55)),[0,-.6,0]));
      hands.push(wrist);
      const side=s===nearSide, tone=side?1:.8, sleeve={hex:kit.shirt,k:tone};
      const fore={hex:kit.forearm||kit.shirt,k:tone};
      const cuff=v3.add(elbow,v3.mul(v3.sub(wrist,elbow),.8));
      const force=pose.reach===k?3:0;
      parts.push({ arm:true, d:depth(sh,elbow)+force, paint:pass=>{
        limbPass([[P(sh),R(.04)],[P(elbow),R(.03)]],sleeve,pass);
      }});
      parts.push({ arm:true, d:depth(elbow,wrist)+force+.001, paint:pass=>{
        limbPass([[P(elbow),R(.029)],[P(cuff),R(.023)]],fore,pass);
        if (kit.gauntlet) limbPass([[P(v3.add(elbow,v3.mul(v3.sub(wrist,elbow),.5))),R(.03)],[P(cuff),R(.031)]],{hex:kit.glove,k:tone},pass);
        // Hand: a mitt at the grip point.
        const hp=P(wrist), hr=R(kit.glove?.031:.027);
        if (pass==='rim') { ctx.beginPath(); ctx.arc(hp[0],hp[1],hr+rimW,0,2*Math.PI); ctx.fillStyle=RIM; ctx.fill(); }
        else {
          const c=kit.glove||SKIN;
          ctx.beginPath(); ctx.arc(hp[0],hp[1],hr+.75,0,2*Math.PI); ctx.fillStyle=shade(c,.45); ctx.fill();
          ctx.beginPath(); ctx.arc(hp[0],hp[1],hr,0,2*Math.PI); ctx.fillStyle=shade(c,tone); ctx.fill();
          ctx.beginPath(); ctx.arc(hp[0]-hr*.3,hp[1]-hr*.32,hr*.45,0,2*Math.PI); ctx.fillStyle=shade(c,tone*1.2); ctx.fill();
        }
      }});
    }
    // Legs: thigh and shin taper, and a boot points along the figure's heading.
    for (const k of [0,1]) {
      if (opt.only) break;
      const s=k?1:-1, foot=W(pose.feet[k]);
      const [knee,ankle]=limb(hips[k],foot,BODY.thigh*H,BODY.shin*H,v3.add(v3.mul(f,1),v3.mul(r,s*.12)));
      const tone=s===nearSide?1:.78, cloth={hex:kit.pants,k:tone};
      const heel=v3.add(ankle,v3.add(v3.mul(f,-.03*H),[0,-.012*H,0])), toe=v3.add(ankle,v3.add(v3.mul(f,.085*H),[0,-.016*H,0]));
      const seated=Math.abs(knee[1]-hips[k][1])<.12*H;
      parts.push({ leg:true, d:seated?depth(hips[k],knee)+.5:-2+depth(knee,ankle), paint:pass=>{
        limbPass([[P(hips[k]),R(.054)],[P(knee),R(.04)],[P(ankle),R(.03)]],cloth,pass);
        limbPass([[P(heel),R(.027)],[P(toe),R(.022)]],{hex:BOOT,k:tone*1.15},pass);
      }});
    }
    // Torso: hips and belt in the trousers, then the shirt up to the collar.
    const hipsShell=shell([
      {c:at(pel,-.055),w:.083*H,d:.058*H},{c:at(pel,.0),w:.087*H,d:.06*H},{c:at(pel,.045),w:.082*H,d:.057*H}],fw,r);
    const shirt=shell([
      {c:at(pel,.04),w:.081*H,d:.056*H},{c:at(pel,.11),w:.084*H,d:.058*H},{c:at(che,-.08),w:.106*H,d:.067*H},
      {c:at(che,-.02),w:.116*H,d:.066*H},{c:at(che,.025),w:.096*H,d:.056*H},{c:at(che,.05),w:.05*H,d:.042*H}],fw,r);
    const vest=kit.vest&&shell([
      {c:at(pel,.035),w:.088*H,d:.063*H},{c:at(pel,.11),w:.09*H,d:.064*H},{c:at(che,-.08),w:.112*H,d:.073*H},
      {c:at(che,-.025),w:.118*H,d:.071*H}],fw,r);
    if (!opt.only) parts.push({ d:0, paint:pass=>{
      shellPass(hipsShell,kit.pants,pass);
      shellPass(shirt,kit.shirt,pass);
      if (vest) shellPass(vest,kit.vest,pass);
      if (pass==='rim') return;
      band(hipsShell,1.8,'#0d1523',Math.max(1,.017*H));                 // belt
      if (v3.dot(fw,VIEW)>.15 && !kit.apron && !kit.vest) {
        const [bx,by]=P(v3.add(at(pel,.04),v3.mul(fw,.06*H)));
        ctx.fillStyle='#9aa9bd'; ctx.fillRect(bx-.012*H,by-.009*H,.024*H,.018*H);
      }
      if (vest) {
        // Reflective bands round the vest and over the shoulders, open at the front.
        for (const u of [.85,2.35]) band(vest,u,SHINE,Math.max(.8,.026*H));
        for (const i of [2,SEG-2]) seam(vest,i,SHINE,Math.max(.8,.022*H),0,3);
        seam(vest,0,shade(kit.vest,.5),Math.max(.7,.012*H));
        for (const s of [-1,1]) {
          const strap=[v3.add(v3.add(at(che,-.025),v3.mul(fw,.066*H)),v3.mul(r,s*.062*H)),
            v3.add(v3.add(at(che,.03),v3.mul(fw,.02*H)),v3.mul(r,s*.07*H)),
            v3.add(v3.add(at(che,.03),v3.mul(fw,-.02*H)),v3.mul(r,s*.07*H)),
            v3.add(v3.add(at(che,-.025),v3.mul(fw,-.066*H)),v3.mul(r,s*.062*H))];
          path(strap,shade(kit.vest,1.06),Math.max(1.2,.04*H));
          path(strap,SHINE,Math.max(.7,.016*H));
        }
      }
      if (kit.apron) apron(kit.apron);
    }});
    // Bib apron: the front panel and neck strap, or the ties and bow from behind.
    function apron(c) {
      const fwd=(p,w,d)=>v3.add(v3.add(p,v3.mul(fw,d*H)),v3.mul(r,w*H));
      const front=v3.dot(fw,VIEW)>0;
      if (front) {
        const q=[fwd(at(che,-.055),.07,.07),fwd(at(che,-.055),-.07,.07),fwd(at(pel,.1),-.084,.062),fwd(at(pel,-.2),-.1,.075),
          fwd(at(pel,-.2),.1,.075),fwd(at(pel,.1),.084,.062)];
        path([q[0],fwd(at(che,.045),.035,.03),fwd(at(che,.045),-.035,.03),q[1]],shade(c,.85),Math.max(1,.016*H));
        path(q,shade(c,.42),1.3,shade(c,lit(fw)));
        path([fwd(at(pel,-.04),.055,.07),fwd(at(pel,-.04),-.055,.07)],shade(c,.7),Math.max(.8,.012*H));     // pocket
        path([fwd(at(pel,.06),.09,.062),fwd(at(pel,.06),.13,.04)],shade(c,.8),Math.max(.8,.014*H));         // tie
      } else {
        const tie=at(pel,.07);
        path([fwd(tie,.086,-.02),fwd(tie,.06,-.055),fwd(tie,-.06,-.055),fwd(tie,-.086,-.02)],shade(c,.85),Math.max(1,.018*H));
        const knot=fwd(tie,0,-.062);
        for (const s of [-1,1]) path([knot,fwd(tie,s*.03,-.064),fwd(tie,s*.034,-.06),knot],shade(c,.95),Math.max(1,.014*H));
        for (const s of [-1,1]) path([knot,fwd(at(pel,-.01),s*.02,-.062)],shade(c,.8),Math.max(.8,.011*H));
        path([fwd(at(che,.04),.035,-.035),fwd(at(che,.06),0,-.04),fwd(at(che,.04),-.035,-.035)],shade(c,.8),Math.max(1,.014*H));
      }
    }
    // Neck and head, drawn after the shoulders.
    if (!opt.only) parts.push({ d:.002, paint:pass=>{
      const n0=P(at(che,.03)), n1=P(v3.add(head,[0,-.045*H,0])), [hx,hy]=P(head), rx=R(.058), ry=R(.066);
      if (pass==='rim') {
        capsule(n0,n1,R(.028)+rimW,R(.026)+rimW); ctx.fillStyle=RIM; ctx.fill();
        ctx.beginPath(); ctx.ellipse(hx,hy,rx+rimW,ry+rimW,0,0,2*Math.PI); ctx.fill();
        return;
      }
      capsule(n0,n1,R(.028),R(.026)); ctx.fillStyle=shade(SKIN,.78); ctx.fill();
      drawHead(hx,hy,rx,ry);
    }});
    function drawHead(hx,hy,rx,ry) {
      const fs=v3.unit([(f[0]-f[2])*.89,(f[0]+f[2])*.36,0]), toward=v3.dot(f,VIEW);
      // Skin, with the side away from the light in shadow.
      ctx.beginPath(); ctx.ellipse(hx,hy,rx,ry,0,0,2*Math.PI);
      ctx.fillStyle=shade(SKIN,.72); ctx.fill();
      ctx.save(); ctx.clip();
      ctx.beginPath(); ctx.ellipse(hx-rx*.22,hy-ry*.12,rx*.95,ry*.98,0,0,2*Math.PI); ctx.fillStyle=SKIN; ctx.fill();
      if (kit.hair) {
        // Hair over the crown and the back of the head; less of it when facing us.
        const back=Math.max(0,-toward), cover=.42+.5*back;
        ctx.beginPath(); ctx.ellipse(hx-fs[0]*rx*.55*(1-back),hy-ry*(1-cover)-fs[1]*ry*.3,rx*1.05,ry*cover*1.15,0,0,2*Math.PI);
        ctx.fillStyle=kit.hair; ctx.fill();
        ctx.beginPath(); ctx.ellipse(hx-rx*.3,hy-ry*.75,rx*.45,ry*.16,-.3,0,2*Math.PI); ctx.fillStyle=shade(kit.hair,1.6); ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(hx,hy,rx,ry,0,0,2*Math.PI); ctx.lineWidth=1.2; ctx.strokeStyle=shade(SKIN,.4); ctx.stroke();
      if (H>100 && toward>.25) {
        // At the larger scale a face turned toward us gets eyes, placed on the
        // head's surface so they turn with it.
        const on=d=>[hx+(d[0]-d[2])*.89/1.26*rx,hy+((d[0]+d[2])*.36-d[1])/1.12*ry];
        for (const s of [-1,1]) {
          const d=v3.unit(v3.add(v3.add(v3.mul(f,.93),v3.mul(r,s*.34)),[0,.04,0]));
          if (v3.dot(d,VIEW)<.2) continue;
          const [ex,ey]=on(d);
          ctx.beginPath(); ctx.ellipse(ex,ey,Math.max(.7,.0055*H),Math.max(.8,.007*H),0,0,2*Math.PI); ctx.fillStyle='#2a1c18'; ctx.fill();
        }
      }
      if (H>60 && Math.abs(toward)<.85) {
        // An ear on the visible side.
        const es=v3.dot(r,VIEW)>0?1:-1, ep=P(v3.add(head,v3.mul(r,es*.056*H)));
        ctx.beginPath(); ctx.ellipse(ep[0],ep[1]+ry*.05,rx*.16,ry*.22,0,0,2*Math.PI); ctx.fillStyle=shade(SKIN,.86); ctx.fill();
      }
      if (kit.helmet) {
        // Welding helmet: the shell sits over the face; from behind only its rim
        // shows round the head, with the headgear band over the crown.
        const sx=hx+fs[0]*rx*.42, sy=hy+fs[1]*ry*.36-ry*.02;
        ctx.save();
        if (toward<0) {
          ctx.beginPath(); ctx.rect(hx-rx*3,hy-ry*3,rx*6,ry*6); ctx.ellipse(hx,hy,rx*1.02,ry*1.02,0,0,2*Math.PI,true); ctx.clip('evenodd');
        }
        ctx.beginPath(); ctx.ellipse(sx,sy,rx*1.12,ry*1.16,0,0,2*Math.PI);
        ctx.fillStyle=kit.helmet; ctx.fill(); ctx.lineWidth=1.1; ctx.strokeStyle='rgba(255,206,149,.7)'; ctx.stroke();
        ctx.restore();
        ctx.beginPath(); ctx.ellipse(hx,hy-ry*.42,rx*.98,ry*.34,0,Math.PI*.95,Math.PI*2.05);
        ctx.strokeStyle='#3d5270'; ctx.lineWidth=Math.max(1,.014*H); ctx.stroke();
        if (toward>-.2) {
          const lx=hx+fs[0]*rx*.7, ly=hy+fs[1]*ry*.55;
          ctx.fillStyle='#2a1d10'; ctx.fillRect(lx-rx*.45,ly-ry*.3,rx*.9,ry*.38);
          ctx.fillStyle='rgba(255,206,149,.5)'; ctx.fillRect(lx-rx*.45,ly-ry*.3,rx*.9,ry*.07);
        }
      } else if (kit.cap) {
        // Ball cap: a soft crown and a bill that points where the figure faces.
        const cy=hy-ry*.28;
        if (toward>-.55) {
          const bx=hx+fs[0]*rx*.92, by=cy+fs[1]*ry*.5+ry*.12;
          ctx.beginPath(); ctx.ellipse(bx,by,rx*.66,ry*.21,Math.atan2(fs[1],fs[0])*.35,0,2*Math.PI);
          ctx.fillStyle=shade(kit.cap,.62); ctx.fill(); ctx.lineWidth=.8; ctx.strokeStyle=shade(kit.cap,.35); ctx.stroke();
        }
        ctx.beginPath(); ctx.ellipse(hx,cy,rx*1.03,ry*.9,0,Math.PI,2*Math.PI); ctx.closePath();
        ctx.fillStyle=kit.cap; ctx.fill(); ctx.lineWidth=.9; ctx.strokeStyle=shade(kit.cap,.4); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx,cy,rx*1.03,ry*.2,0,0,Math.PI); ctx.fillStyle=shade(kit.cap,.8); ctx.fill();
        ctx.beginPath(); ctx.ellipse(hx-rx*.38,cy-ry*.55,rx*.24,ry*.14,-.5,0,2*Math.PI); ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fill();
      } else if (kit.hat) {
        // Hard hat: a narrow brim that runs out to a peak at the front, the dome
        // with its crown ridge, and a highlight.
        const by=hy-ry*.32, bx=hx+fs[0]*rx*.32, byy=by+fs[1]*ry*.3;
        ctx.beginPath(); ctx.ellipse(bx,byy,rx*1.24,ry*.44,0,0,2*Math.PI);
        ctx.fillStyle=shade(kit.hat,.8); ctx.fill(); ctx.lineWidth=.9; ctx.strokeStyle=shade(kit.hat,.4); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx,by,rx*1.08,ry*1.0,0,Math.PI,2*Math.PI); ctx.closePath();
        ctx.fillStyle=kit.hat; ctx.fill(); ctx.strokeStyle=shade(kit.hat,.4); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx,by,rx*1.08,ry*.26,0,0,Math.PI); ctx.fillStyle=shade(kit.hat,.88); ctx.fill();
        ctx.beginPath(); ctx.moveTo(hx-fs[0]*rx*.5,by-ry*.98); ctx.quadraticCurveTo(hx+fs[0]*rx*.2,by-ry*1.1,hx+fs[0]*rx*.8,by-ry*.58);
        ctx.strokeStyle=shade(kit.hat,.75); ctx.lineWidth=Math.max(.8,.014*H); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(hx-rx*.42,by-ry*.6,rx*.28,ry*.18,-.5,0,2*Math.PI); ctx.fillStyle='rgba(255,255,255,.55)'; ctx.fill();
      }
    }
    parts.sort((p,q)=>p.d-q.d);
    // One light rim round the whole figure, then each part far to near with its
    // own dark contour, so a near limb stays separate from the torso behind it.
    // opt.only draws just the arms (to lay them over a counter); opt.noArms the rest.
    const draw=parts.filter(p=>opt.only ? p.arm : !(opt.noArms && p.arm));
    for (const p of draw) p.paint('rim');
    for (const p of draw) p.paint('body');
    return { hands, head };
  }
  // Ready-made poses in body heights. t drives the small working motions.
  const POSE = {
    stand:()=>({ pelvis:[0,0,.53], chest:[.01,0,.81], head:[.02,0,.925],
      feet:[[-.01,-.075,.035],[.02,.08,.035]], hands:[[-.03,-.17,.45],[-.03,.17,.45]] }),
    seated:()=>({ pelvis:[0,0,0], chest:[-.03,0,.29], head:[-.01,0,.405],
      feet:[[.3,-.085,-.16],[.3,.085,-.16]], hands:[[.27,-.07,.17],[.27,.07,.17]] }),
    lean:(k)=>({ pelvis:[-.02,0,.52], chest:[.06*k,0,.79], head:[.1*k,0,.895],
      feet:[[-.03,-.09,.035],[.06,.09,.035]], hands:[[-.02,-.17,.44],[-.02,.17,.44]] })
  };

  function base(t) {
    ctx.clearRect(0,0,840,510);
    const back=ctx.createRadialGradient(420,262,30,420,262,420);
    back.addColorStop(0,'#172f50');back.addColorStop(1,'#06101e');
    ctx.fillStyle=back; ctx.fillRect(0,0,840,510);
    ctx.lineJoin='round'; ctx.lineCap='round';
    for (let i=-440;i<=440;i+=40) {
      line([-440,0,i],[440,0,i],'#7294bd28',.84);
      line([i,0,-440],[i,0,440],'#7294bd28',.84);
    }
    box(-250,-7,-145,500,7,290,'dark');
    for (let x=-240;x<=240;x+=24) line([x,0,-144],[x,0,144],'#455e7b66',.75);
    for (let z=-120;z<=120;z+=24) line([-248,0,z],[248,0,z],'#455e7b66',.75);
    for (const x of [-250,250]) for (const z of [-145,145]) {
      path([[x-Math.sign(x)*20,0,z],[x,0,z],[x,0,z-Math.sign(z)*20]],red,2);
    }
    glow(-48,0,-12,240,'#6988bc',.41,.23);
    glow(140,0,56,124,red,.35,.10+.03*Math.sin(t*1.2));
  }
  function overhead(x,y,z,w,light=white) {
    box(x,y,z,w,3,4,light===warm?'warm':'lamp',.7);
    glow(x+w/2,y,z,w,light,.62,.24);
    glow(x+w/2,0,z,w*1.32,light,.38,.14);
    path([[x,y,z],[x+w,y,z],[x+w+26,0,z],[x-26,0,z]],null,0,light+'0b');
  }
  function warehouse(t) {
    // Three reinforced storage bays, with a clear travel lane in front.
    for (let bay=0;bay<3;bay++) {
      const x=-216+144*bay;
      shadow(x,-124,140,82);
      for (const u of [0,140]) box(x+u,0,-122,4,171,4,'dark');
      for (let level=0;level<3;level++) {
        const y=level*52+4;
        box(x,y,-124,143,4,66,'metal');
        for (let i=0;i<3;i++) {
          if ((bay===1 && level===1 && i===0)||(bay===0 && level===2 && i===2)) continue;
          crate(x+6+i*44,y+4,-113,39,level===2?27:34,48,(bay+level+i*3)%7===0?'red':'load');
        }
        line([x,y+2,-57],[x+142,y+2,-57],level===1?red:steel,1.75);
      }
      for (const u of [0,140]) box(x+u,0,-59,4,171,4,'metal');
      overhead(x+30,169,-68,80,bay===1?warm:white);
    }
    for (const z of [-24,109]) {
      ctx.setLineDash([14,14]); line([-240,0,z],[240,0,z],'#a4b6cc',1.2); ctx.setLineDash([]);
    }
    // A picker checks the pallets in the far bay, clear of the forklift's lane.
    const pa=-Math.PI/2+.18;
    const picker=POSE.stand();
    picker.hands[1]=local(150,-30,pa,64,0,[157,47+3*Math.sin(t*1.4),-44]);
    picker.hands[0]=[.16,-.12,.55]; picker.reach=1;
    const pick=person(150,-30,pa,64,picker,KITS.hivis);
    box(pick.hands[1][0]-2,pick.hands[1][1]-1,pick.hands[1][2]-6,4,4,7,'black',.7);
    box(pick.hands[0][0]-4,pick.hands[0][1]-3,pick.hands[0][2]-3,8,7,1,'glass',.6);
    const x=-27+103*Math.sin(t*.42), y=19+6*Math.cos(t*.84);
    shadow(x-51,10,142,69);
    box(x-46,12,14,89,24,49,'red');
    box(x-46,36,16,27,17,45,'red');
    box(x-16,36,29,16,22,27,'black');
    for (const u of [-22,32]) box(x+u,36,14,3,48,3,'dark');
    // Seated driver at the wheel; front guard posts pass in front of the cab.
    line([x+22,38,42],[x+15,57,42],steel,2);
    person(x-6,42,0,64,POSE.seated(),KITS.hivis,{y0:47,shadow:false});
    { const [wx,wy]=point(x+15,58,42); ctx.beginPath(); ctx.ellipse(wx,wy,6.2,2.6,-.38,0,2*Math.PI);
      ctx.strokeStyle='#0b1424'; ctx.lineWidth=2.6; ctx.stroke(); ctx.strokeStyle=steel; ctx.lineWidth=1.1; ctx.stroke(); }
    for (const u of [-22,32]) box(x+u,36,59,3,48,3,'dark');
    // Open overhead guard: a rim and slats, with the driver visible through it.
    const G=[[x-23,85,14],[x+37,85,14],[x+37,85,63],[x-23,85,63],[x-23,85,14]];
    for (const [ink,w] of [['#0b1424',4.2],['#93a9c6',1.7]]) {
      for (const gz of [26,38,50]) line([x-23,85,gz],[x+37,85,gz],ink,w*.8);
      path(G,ink,w);
    }
    box(x-16,88,28,7,5,6,'warm');
    bulb(x-13,94,32,warm,17);
    for (const z of [21,52]) {
      box(x+40,5,z,5,102,5,'metal');
      box(x+41,y-4,z,50,4,5,'metal');
    }
    crate(x+47,y,14,43,40,47,'red');
    for (const u of [-31,26]) wheel(x+u,14,64,14,-x/14);
    bulb(x+39,36,63); glow(x+88,0,47,42,white,.38,.22);
    for (let i=0;i<5;i++) line([x-43+4*i,22,63],[x-43+4*i,29,63],'#391729',2);
  }
  // A carton on the line, cut at xmin/xmax where it is inside a housing, with a
  // shipping label laid on from the left (lab 0..1).
  function carton(x,y,z,w,h,d,m,xmin,xmax,lab) {
    const x0=Math.max(x,xmin), x1=Math.min(x+w,xmax), Y=y+h, Z=z+d;
    if (x1-x0<.5) return;
    box(x0,y,z,x1-x0,h,d,m,.95);
    const ink=m==='red'?'#fa7183':steel;
    for (const u of [.2,.8]) { const s=x+w*u; if (s>x0 && s<x1) path([[s,y,Z],[s,Y,Z],[s,Y,z]],ink,.8); }
    line([x0,Y,z+d*.5],[x1,Y,z+d*.5],ink,.65);
    const L0=x+w*.25, a=Math.max(x0,L0), b=Math.min(x1,L0+14*lab);
    if (lab>0 && b>a+.3) {
      path([[a,y+h*.3,Z],[b,y+h*.3,Z],[b,y+h*.74,Z],[a,y+h*.74,Z]],'#8ea3bf',.6,'#e3ecf7');
      for (const k of [.12,.2,.3,.36,.48,.56]) { const s=L0+14*k; if (s<b) line([s,y+h*.38,Z],[s,y+h*.56,Z],'#22324a',.9); }
      line([L0+14*.7,y+h*.62,Z],[Math.min(b,L0+14*.92),y+h*.62,Z],'#22324a',.8);
    }
  }
  // Smooth steps between keyframes [[time,[x,y,z]],...], held at either end.
  function track(g,K) {
    if (g<=K[0][0]) return K[0][1];
    for (let i=1;i<K.length;i++) if (g<=K[i][0]) {
      const [a,A]=K[i-1], [b,B]=K[i], s=(g-a)/(b-a), k=s*s*(3-2*s);
      return A.map((v,j)=>v+(B[j]-v)*k);
    }
    return K[K.length-1][1];
  }
  // A point in a figure's own frame (forward, right, up in body heights) in the world.
  function world(x,z,a,H,p) {
    const c=Math.cos(a), s=Math.sin(a);
    return [x+(p[0]*c-p[1]*s)*H, p[2]*H, z+(p[0]*s+p[1]*c)*H];
  }
  function manufacturing(t) {
    for (const x of [-200,100]) {
      box(x,0,-114,93,88,52,'dark');
      for (let j=0;j<8;j++) line([x+10,16+j*8,-62],[x+82,16+j*8,-62],steel,.9);
      for (let j=0;j<3;j++) {
        const a=x+9+j*28;
        box(a,88,-104,14,45,16);
        box(a-2,129,-106,18,5,20,'glass');
      }
    }
    box(-55,0,-90,108,184,36,'metal');
    const phase=(t*.33)%1;
    const h=123-41*Math.pow(Math.max(0,Math.cos((phase-.5)*Math.PI*2)),2);
    // Infeed: cartons leave the erector cabinet at the head of the line through a
    // strip curtain.
    box(-250,0,-36,24,96,76,'dark');
    for (let j=0;j<7;j++) line([-246,22+j*7,40],[-230,22+j*7,40],steel,.8);
    box(-246,96,-24,14,6,18,'metal');
    path([[-226,49,-22],[-226,49,36],[-226,79,36],[-226,79,-22]],'#5d7899',1,'#050b16');
    for (let z=-17;z<36;z+=6) line([-226,79,z],[-226,52,z],'#33496a',1.4);
    bulb(-239,103,-15,warm,12);
    shadow(-226,-29,461,78);
    for(let x=-224;x<230;x+=64) for (const z of [-24,34]) box(x,0,z,6,43,7);
    for (const z of [-24,34]) box(242,0,z,6,43,7);
    box(-226,40,-30,476,12,78,'dark');
    for (let i=-22;i<23;i++) line([i*10,52,-29],[i*10,52,48],steel,2);
    // The belt indexes one pitch, then dwells while the carton under the head is
    // pressed and the packer labels the new one.
    const u=Math.max(0,Math.min(1,(phase-.62)/.38));
    const offset=100*u*u*(3-2*u);
    const labelled=Math.max(0,Math.min(1,(phase-.16)/.24)), lab=labelled*labelled*(3-2*labelled);
    for(let i=-3;i<=2;i++) {
      const x=100*i+offset;
      const post=x>50 || (x>-50 && phase>.5);
      const tag=i>=-1?1:i===-2?(phase<.62?lab:1):0;
      carton(x-26,52,-16,52,22,46,post?'red':'load',-226,250,tag);
    }
    // Press head: over the belt, so it is drawn after the cartons it comes down on.
    for (const u of [-21,11]) box(u,h,-8,13,164-h,18,'glass');
    box(-33,h-8,-25,66,9,60,'metal');
    for (let u=-30;u<31;u+=9) line([u,h-7,35],[u+5,h+1,35],warm,2.5);
    // Outfeed: a shrink tunnel swallows each finished carton at the end of the belt.
    box(227,52,-22,23,36,60,'dark');
    for (let j=0;j<3;j++) line([230,63+j*7,38],[247,63+j*7,38],steel,.8);
    line([227,56,38],[250,56,38],red,1.6);
    for (const z of [-16,10]) box(232,88,z,13,4,16,'metal');
    bulb(239,93,33,red,12);
    for(const x of [-58,50]) box(x,0,47,9,169,10);
    box(-58,164,-55,117,18,113,'red');
    overhead(-46,161,49,91);
    for(const x of [-52,52]) bulb(x,174,54,phase>.37 && phase<.64?warm:red,23);
    box(142,0,78,46,60,30,'metal');
    box(148,23,108,32,29,1,'glass');
    for(let i=0;i<4;i++) line([153,45-i*4,110],[169+i*2,45-i*4,110],white);
    bulb(169,14,109,red,14);
    // A packer at the head of the line steadies each new carton and smooths its
    // shipping label on; an operator works the press panel.
    const KX=-222, KZ=58, ka=-.9, packer=POSE.lean(1.35);
    const kw=p=>world(KX,KZ,ka,88,p), label=s=>[-213+14*s,63.5,31.6];
    const restR=kw([.1,.13,.49]), restL=kw([.1,-.13,.49]);
    const handR=track(phase,[[.06,restR],[.16,label(0)],[.4,label(1)],[.44,v3.add(label(1),[0,0,1.6])],[.55,restR]]);
    const handL=track(phase,[[.08,restL],[.17,[-219,75.6,27]],[.43,[-219,75.6,27]],[.55,restL]]);
    packer.hands=[local(KX,KZ,ka,88,0,handL),local(KX,KZ,ka,88,0,handR)];
    person(KX,KZ,ka,88,packer,KITS.hivis);
    const oa=-Math.PI/2+.12, operator=POSE.stand(), press=Math.max(0,Math.sin(t*1.1));
    operator.hands[1]=local(160,129,oa,88,0,[168+4*Math.sin(t*.7),45+3*press,111]); operator.reach=1;
    operator.hands[0]=[.02,-.17,.46];
    person(160,129,oa,88,operator,KITS.crew);
  }
  function construction(t) {
    const x=-130,z=-56;
    shadow(x-28,z-28,97,95);
    box(x-18,0,z-18,59,10,59);
    for(let y=10;y<208;y+=28) {
      box(x,y,z,25,2,25,'red');
      frame(x,y,z+25,25,28,red);
      line([x+25,y,z],[x+25,y+28,z+25],red,1.5);
      line([x+25,y,z+25],[x+25,y+28,z],red,1.5);
    }
    for(const a of [x,x+25]) for(const b of [z,z+25]) line([a,10,b],[a,210,b],red,2.4);
    box(x-16,200,z-10,58,10,42,'metal');
    box(x+21,208,z+2,27,23,25,'glass');
    box(-217,183,z-2,42,29,28,'dark');
    for(const b of [z,z+20]) {
      line([-224,212,b],[218,212,b],red,2);
      line([-224,230,b],[218,230,b],red,2);
      for(let k=-224;k<212;k+=26) path([[k,212,b],[k+13,230,b],[k+26,212,b]],red,1.4);
    }
    path([[-205,230,z+20],[-110,247,z+20],[159,230,z+20]],steel);
    line([-110,230,z+20],[-110,247,z+20],red,2);
    bulb(218,230,z+20,red);
    for(const X of [10,172]) for(const Z of [-102,66]) {
      box(X-11,0,Z-11,30,5,30,'metal'); box(X,5,Z,6,79,6,'metal');
    }
    for (const h of [43,81]) {
      for(const X of [10,172]) box(X,h,-102,6,5,174);
      for(const Z of [-102,66]) box(10,h,Z,168,5,6);
      if(h===43) frame(13,5,67,158,38);
    }
    const cx=88+48*Math.sin(t*.36),cy=123+26*Math.cos(t*.45);
    box(cx-10,205,z,20,7,23);
    for (const dx of [-5,5]) line([cx+dx,205,z+10],[cx+dx,cy+35,z+10],white);
    path([[cx-46,cy+9,z+10],[cx,cy+35,z+10],[cx+46,cy+9,z+10]],white,1.3);
    box(cx-64,cy,z+4,128,10,14,'red');
    line([cx-64,cy+4,z+18],[cx+64,cy+4,z+18],red,1.8);
    bulb(cx,205,z+20);
    for(let i=0;i<4;i++) box(-160,4+i*6,91,151,6,15,'metal');
    // An ironworker on the top beam signals the pick; a tagline steadies its end.
    const iron=POSE.stand();
    iron.hands[1]=[.2,.17,1.02+.06*Math.sin(t*2.2)]; iron.hands[0]=[.04,-.2,.47]; iron.reach=1;
    person(118,69,-Math.PI/2-.45,37,iron,KITS.hivis,{y0:86});
    // The tagline runs up at an angle from a hand line well clear of the load.
    const end=[cx+64,cy+5,z+11], gx=226, gz=-70, ta=Math.atan2(end[2]-gz,end[0]-gx);
    const tag=POSE.lean(-1.2), hand=k=>[gx+Math.cos(ta)*k,22+k*.5,gz+Math.sin(ta)*k];
    tag.feet=[[.13,-.08,.035],[-.07,.09,.035]];
    tag.hands=[local(gx,gz,ta,37,0,hand(11)),local(gx,gz,ta,37,0,hand(6))];
    path([[gx+6,1,gz+9],hand(6),hand(11),end],'#c6d6ee',1);
    person(gx,gz,ta,37,tag,KITS.crew);
  }

  function railshop(t) {
    for (let x=-200;x<=200;x+=100) {
      box(x,0,-109,7,151,9);
      if (x<200) {
        frame(x,13,-100,100,116,'#405c7c');
        overhead(x+14,145,-99,68,warm);
      }
    }
    box(-209,151,-107,432,8,12,'metal');
    for (let x=-232;x<240;x+=16) box(x,0,-42,6,2,103,'dark',.55);
    for (const z of [-17,42]) box(-248,2,z,496,4,4,'metal');
    shadow(-197,-27,392,79);
    for(const x of [-151,99]) {
      box(x-19,15,-21,98,20,72,'black');
      for(let u=0;u<3;u++) wheel(x+u*28,19,53,13);
      line([x-9,20,54],[x+64,20,54],steel,5);
    }
    box(-193,35,-26,370,12,82,'metal');
    box(-183,47,-18,240,70,61,'dark');
    for(let x=-177;x<50;x+=12) {
      line([x,54,43],[x,106,43],steel,.68);
      line([x,117,-14],[x,117,40],steel,.68);
    }
    box(-186,80,43,249,10,1,'red');
    box(54,47,-22,75,85,71,'red');
    box(50,132,-27,82,5,81,'metal');
    for(const x of [60,95]) box(x,98,49,29,26,1,'glass');
    for (const z of [-15,15]) box(129,98,z,1,27,26,'glass');
    box(129,47,-17,42,43,62);
    box(168,42,-23,9,17,77,'red');
    for (const z of [-12,40]) bulb(172,81,z,white,31);
    for(let x=-177;x<169;x+=32) line([x,48,56],[x,69,56]);
    line([-177,69,56],[170,69,56],white,1.5);
    // An inspector checks the trucks by flashlight.
    const sweep=Math.sin(t*.8), spot=[-124+14*sweep,19,55], ia=-Math.PI/2+.3;
    const inspector=POSE.lean(.7);
    inspector.hands[1]=local(-152,88,ia,56,0,[-146+3*sweep,26,72]); inspector.hands[0]=[.13,-.11,.6]; inspector.reach=1;
    const insp=person(-152,88,ia,56,inspector,KITS.hivis);
    path([insp.hands[1],[spot[0]-5,spot[1]+4,spot[2]],[spot[0]+5,spot[1]-4,spot[2]]],null,0,'rgba(220,236,255,.1)');
    glow(...spot,16,white,.8,.5);
    disc(insp.hands[1],2,white);
    box(-100,0,88,41,31,26,'red'); wheel(-90,6,114,6);wheel(-69,6,114,6);
    // Welder at the side sill: the bead runs slowly along the seam with a small weave.
    const weldX=20+9*Math.sin(t*.55)+.7*Math.sin(t*8), tip=[weldX,40,57];
    const grip=[weldX+1,41.5,62.5], wa=-Math.PI/2+.14;
    path([[-60,18,105],[-41,2,119],[6,1,90],[36,1,76],[32,22,72],grip],steel,1.6);
    // The arc lights the car behind the welder, who stands in silhouette against it.
    const arc=Math.sin(t*3.3)>-.48;
    if (arc) bulb(weldX,40,57,white,39+10*Math.sin(47*t));
    const welder=POSE.lean(1);
    welder.hands=[local(20,70,wa,56,0,[grip[0]-4,grip[1]-1.5,grip[2]+1.5]),local(20,70,wa,56,0,grip)];
    welder.reach=1;
    const weld=person(20,70,wa,56,welder,KITS.weld);
    line(weld.hands[1],tip,'#9fb2cb',2.4);
    if (arc) {
      glow(weldX,40,57,9,white,1,.9);
      for(let k=0;k<17;k++) {
        const a=(k*.618+t*(1.8+(k%5)*.09))%1;
        const spark=p=>[weldX+Math.sin(k*31)*p*32,40+(k%4)*p*5-40*p*p,57+p*(k%8)*4];
        line(spark(a*.87),spark(a),warm,1.2);
      }
    }
  }
  function grocery(t) {
    // Lit store shelving, then the checkout: belt, scanner window, register and bag.
    for (const x of [-207,-69,69]) {
      box(x,0,-128,132,152,5,'dark');
      for (let j=0;j<4;j++) {
        const y=4+36*j;
        box(x,y,-124,130,3,48);
        for(let k=0;k<8;k++) {
          const h=16+((k+5*j)%4)*3;
          const color=['metal','load','red','load','warm','glass'][((k>>1)+j+Math.abs(x))%6];
          box(x+4+k*15,y+3,-104,12,h,23,color,.75);
          line([x+5+k*15,y+10,-81],[x+14+k*15,y+10,-81],white,1.4);
        }
        for (const u of [8,51,89]) line([x+u,y+1,-76],[x+u+9,y+1,-76],white,2);
      }
      overhead(x+8,150,-81,114);
    }
    // A stocker faces the shelves and lifts a product to the third shelf, holding
    // it at the shelf edge, clear of the stock already there.
    const lift=.5-.5*Math.cos(t*1.1), sa=-Math.PI/2+.1;
    const stocker=POSE.stand();
    stocker.hands[1]=local(-150,-56,sa,140,0,[-137,86+18*lift,-71]); stocker.hands[0]=[.16,-.1,.56]; stocker.reach=1;
    const stock=person(-150,-56,sa,140,stocker,KITS.store);
    box(stock.hands[1][0]-5,stock.hands[1][1]-3,stock.hands[1][2]-7,10,12,8,'warm',.75);

    /* Checkout. Items ride the belt to its end. The cashier, standing behind the
       counter at the scanner, takes each one in the right hand, sweeps it over the
       scanner window (it beeps), takes it in the left and drops it in the bag. One
       item per cycle of P seconds; the belt moves one item spacing S per cycle. */
    const P=2.6, S=62, V=S/P, u=t/P, n=Math.floor(u), g=u-n;
    const goods=k=>{ const m=((k%6)+6)%6;
      return { h:[12,18,15,21,14,17][m], m:['red','load','warm','glass','metal','red'][m], cap:m%2===1 }; };
    const ware=([x,y,z],it)=>{
      box(x,y,z,15,it.h,16,it.m,.9);
      line([x+2.5,y+it.h*.55,z+16],[x+12.5,y+it.h*.55,z+16],white,1.5);
      if (it.cap) box(x+4,y+it.h,z+4.5,7,3,7,'metal',.8);
    };
    const ease=s=>s<=0?0:s>=1?1:s*s*(3-2*s), mix=(p,q,k)=>p.map((v,i)=>v+(q[i]-v)*k);
    // Item corners: at the belt end, over the scanner (sweep from B to C), over the bag.
    const A=[19,75,20], B=[47,78.5,18], C=[64,78.5,18], D=[100.5,99.5,16], FLOOR=74;
    const bag={x0:97,x1:119,z0:15,z1:33,y0:73,y1:97};
    function held(e) {
      if (e<.08) return A;
      if (e<.4) { const k=ease((e-.08)/.32), p=mix(A,B,k); p[1]+=3*Math.sin(Math.PI*k); return p; }
      if (e<.52) return mix(B,C,ease((e-.4)/.12));
      if (e<.78) { const p=mix(C,D,ease((e-.52)/.26)); p[1]=C[1]+(D[1]-C[1])*ease((e-.52)/.12); return p; }
      const f=Math.min(1,(e-.78)/.12); return [D[0],D[1]-(D[1]-FLOOR)*f*f,D[2]];
    }
    const cur=goods(n), nxt=goods(n+1), item=held(g);
    const gripR=(p,it)=>[p[0]+3.5,p[1]+it.h+1.8,p[2]+4.5], gripL=(p,it)=>[p[0]+11.5,p[1]+it.h+1.8,p[2]+4.5];
    // Right hand: carries the item from the belt to the window, then goes back for
    // the next one and meets it as it arrives at the end of the belt.
    let handR;
    if (g<.52) handR=gripR(item,cur);
    else {
      const onBelt=e=>[A[0]-S*(1-e),A[1],A[2]], off=v3.add(gripR(C,cur),[0,8,-3]);
      const hover=v3.add(gripR(onBelt(.88),nxt),[0,7,0]);
      if (g<.6) handR=mix(gripR(C,cur),off,ease((g-.52)/.08));
      else if (g<.88) handR=mix(off,hover,ease((g-.6)/.28));
      else { const q=gripR(onBelt(g),nxt); handR=[q[0],q[1]+7*(1-ease((g-.88)/.12)),q[2]]; }
    }
    // Left hand: rests by the window, takes the item during the scan, bags it.
    const rest=[87,78.5,5];
    let handL;
    if (g<.3) handL=rest;
    else if (g<.42) handL=mix(rest,gripL(item,cur),ease((g-.3)/.12));
    else if (g<.78) handL=gripL(item,cur);
    else {
      const up=v3.add(gripL(D,cur),[0,6,0]);
      handL=g<.84?mix(gripL(D,cur),up,ease((g-.78)/.06)):mix(up,rest,ease((g-.84)/.16));
    }
    // The cashier shifts his weight toward the belt, then toward the bag.
    const CX=66, CZ=-12, ca=Math.PI/2, cashier=POSE.lean(.5);
    const sway=track(g,[[0,[.042]],[.22,[.03]],[.44,[0]],[.62,[-.032]],[.8,[-.04]],[.92,[.01]],[1,[.042]]])[0];
    cashier.pelvis[1]+=sway*.35; cashier.chest[1]+=sway; cashier.head[1]+=sway*1.15;
    cashier.hands=[local(CX,CZ,ca,140,0,handL),local(CX,CZ,ca,140,0,handR)];
    // He stands behind the counter: body first, the counter over his legs, then
    // everything on the counter, and his arms last, over the counter top.
    person(CX,CZ,ca,140,cashier,KITS.till,{noArms:true});
    shadow(-213,8,427,97);
    box(-204,0,9,394,68,85,'dark');
    box(-211,68,3,408,5,97,'metal');
    for(const u of [-200,-90,20,130]) line([u,4,94],[u,61,94],'#667d99');
    line([-204,55,94],[188,55,94],red,2);
    box(-209,73,8,243,2,85,'black');
    for (let i=0;i<11;i++) {
      const x=-209+(22*i+V*t)%242;
      line([x,75,9],[x,75,92],'#42617d',.7);
    }
    line([34,75,8],[34,75,93],steel,1.5);
    // Scanner window set into the counter, and the register display at the back.
    const over=ease((g-.34)/.06)*(1-ease((g-.52)/.06)), beep=Math.exp(-Math.pow((g-.46)/.03,2));
    box(44,73,13,38,.8,26,'metal',.8);
    box(46,73.8,15,34,.8,22,'red',.8);
    ctx.globalAlpha=.55+.45*over;
    for (const [a,b] of [[17,35],[35,17]]) line([49,74.7,a],[77,74.7,b],'#ff9aa6',.7);
    ctx.globalAlpha=1;
    glow(63,75,26,30,red,.45,.18+.3*over);
    box(151,73,4,7,31,6,'metal');
    box(132,104,3,46,32,6,'metal');
    box(135,107,9,40,26,1,'glass');
    for (let i=0;i<3;i++) line([139,129-i*5,10.2],[156+(i%3)*5,129-i*5,10.2],i===2&&beep>.1?SHINE:white,1.3);
    line([139,113,10.2],[149,113,10.2],red,1.6); line([160,113,10.2],[170,113,10.2],red,1.6);
    // Items waiting on the belt fade in at its far end.
    for (let k=n+1;k<=n+5;k++) {
      const x0=A[0]+S*(u-k);
      if (x0<-209) continue;
      ctx.globalAlpha=Math.min(1,(x0+209)/24);
      ware([x0,A[1],A[2]],goods(k));
    }
    ctx.globalAlpha=1;
    // Paper bag: inside faces, then what is in it or over it, then the outside.
    const {x0:bx0,x1:bx1,z0:bz0,z1:bz1,y0:by0,y1:by1}=bag, kraft='#d2ad84';
    // The top edge is serrated, as on a paper sack.
    const teeth=(p,q)=>{ const k=Math.round(Math.hypot(q[0]-p[0],q[2]-p[2])/2.2), out=[];
      for (let i=0;i<=k;i++) out.push([p[0]+(q[0]-p[0])*i/k,by1-(i%2)*1.2,p[2]+(q[2]-p[2])*i/k]); return out; };
    path([[bx0,by0,bz0],[bx1,by0,bz0],[bx1,by1,bz0],[bx0,by1,bz0]],'#6e5039',.8,'#35261b');
    path([[bx0,by0,bz0],[bx0,by0,bz1],[bx0,by1,bz1],[bx0,by1,bz0]],'#6e5039',.8,'#412f22');
    if (g<.9) ware([D[0],FLOOR,D[2]],goods(n-1));
    ware(item,cur);
    if (over>0) {
      ctx.globalAlpha=over;
      line([item[0],item[1]+.4,item[2]+16],[item[0]+15,item[1]+.4,item[2]+16],red,1.5);
      ctx.globalAlpha=1;
    }
    path([[bx0,by0,bz1],[bx1,by0,bz1],...teeth([bx1,0,bz1],[bx0,0,bz1])],kraft,.9,'#8a6a4c');
    path([[bx1,by0,bz0],[bx1,by0,bz1],...teeth([bx1,0,bz1],[bx1,0,bz0])],kraft,.9,'#664d37');
    line([bx1,by0+1,(bz0+bz1)/2],[bx1,by1-2.5,(bz0+bz1)/2],'#4e3a2a',.8);
    line([bx0,by1-4.5,bz1],[bx1,by1-4.5,bz1],'#a7845f',.8); line([bx1,by1-4.5,bz0],[bx1,by1-4.5,bz1],'#8c6c4d',.8);
    if (beep>.05) bulb(63,75.5,26,red,6+16*beep);
    person(CX,CZ,ca,140,cashier,KITS.till,{only:'arms'});
  }

  // A wheel turned 90°: in the plane x = const, for a trailer parked along z.
  function wheelX(x,y,z,r) {
    ctx.save();
    ctx.translate(...point(x,y,z));
    ctx.transform(-.89,.36,0,-1,0,0);
    for (const [radius,surface,edge] of [[r,'#040b14',steel],[r*.74,'#1b283d','#516883'],[r*.29,'#344961',white]]) {
      ctx.beginPath(); ctx.arc(0,0,radius,0,2*Math.PI);
      ctx.fillStyle=surface; ctx.fill(); ctx.lineWidth=1; ctx.strokeStyle=edge; ctx.stroke();
    }
    ctx.restore();
  }
  function transportation(t) {
    /* A freight terminal at night: the dock wall and its doors, a trailer backed
       in at the far door, and a tractor-trailer pulled up in the lane while its
       driver walks the pre-trip and a spotter waves the lane clear. */
    // Dock wall, with a parapet along the roof.
    shadow(-238,-150,476,26);
    box(-238,0,-147,476,126,19,'dark');
    box(-241,126,-150,482,6,25,'metal');
    for (let x=-226;x<238;x+=30) line([x,4,-127.6],[x,122,-127.6],'#2a3d58',.7);
    const doors=[-186,-96,-6,84,174], roll=.5-.5*Math.cos(t*.42);
    doors.forEach((dx,i)=>{
      const Z=-127.5, open=i===2?1:i===1?.18+.62*roll:0, top=30+82*open;
      // the seal round the opening, then the inside where the door is up
      path([[dx-6,24,Z],[dx+70,24,Z],[dx+70,118,Z],[dx-6,118,Z]],'#0b1424',1,'#0a1220');
      if (open>0) {
        path([[dx,30,Z],[dx+64,30,Z],[dx+64,top,Z],[dx,top,Z]],null,0,'#2b2019');
        glow(dx+32,30+30*open,Z,34+22*open,warm,.8,.18+.22*open);
        if (i===2) {
          box(dx+8,30,-140,24,24,12,'load',.7);
          box(dx+36,30,-140,20,16,12,'red',.7);
          box(dx+4,30,-134,58,1,6,'warm',.5);
        }
      }
      if (i!==4) {
        path([[dx,top,Z],[dx+64,top,Z],[dx+64,112,Z],[dx,112,Z]],'#5d7899',.9,'#22344d');
        for (let y=top+7;y<112;y+=7) line([dx,y,Z],[dx+64,y,Z],'#3a5170',.7);
        if (open>0) line([dx,top,Z],[dx+64,top,Z],white,1.2);
      }
      for (const u of [-1,61]) box(dx+u,16,-128,6,10,5,'black',.7);           // bumpers
      line([dx+24,121,Z],[dx+40,121,Z],white,1.4);                            // door number
      box(dx+70,100,-128,3,3,9,'metal',.6);
      bulb(dx+71,99,-118,i===2?warm:white,i===2?18:12);
    });
    glow(26,0,-104,78,warm,.36,.2);
    // A trailer backed in at the far door, its nose toward us on its landing gear.
    shadow(166,-127,74,84);
    box(168,38,-127,70,84,80,'metal');
    for (let z=-120;z<-47;z+=12) line([238,42,z],[238,120,z],'#5f7898',.6);
    box(180,96,-47,46,22,4,'dark');
    for (let j=0;j<3;j++) line([184,101+j*5,-43],[222,101+j*5,-43],steel,.7);
    for (const u of [172,230]) box(u,4,-58,4,34,4,'metal');
    box(170,12,-58,64,4,3,'metal');
    for (const w of [-112,-90]) wheelX(239,15,w,15);
    bulb(237,121,-47,warm,8); bulb(169,121,-47,warm,8);
    // Yard lamp at the left of the lane.
    box(-236,0,-62,5,176,5,'metal');
    box(-236,172,-62,46,4,5,'metal');
    box(-198,166,-63,12,6,7,'lamp',.7);
    bulb(-192,165,-59,white,26);
    glow(-170,0,-30,150,white,.38,.16);
    // The lane.
    for (const z of [8,118]) { ctx.setLineDash([14,14]); line([-244,0,z],[244,0,z],'#a4b6cc',1.2); ctx.setLineDash([]); }
    line([214,0,14],[214,0,112],white,3);
    // Tractor-trailer pulled up in the lane, cab to the right. Trailer first.
    const idle=.35*Math.sin(t*23);
    shadow(-200,20,400,84);
    box(16,32,40,40,5,42,'metal',.8);                                         // fifth wheel
    box(-4,20,42,200,12,38,'black');                                          // tractor frame
    box(-188,30,34,236,10,54,'black');                                        // trailer frame
    for (const u of [30,86]) box(16,4,u,4,36,4,'metal');                      // landing gear
    box(14,4,30,10,3,62,'metal',.7);
    box(-199,12,30,4,8,62,'black');                                           // rear guard
    for (const x of [-182,-150]) box(x-14,22,36,28,8,50,'black',.7);         // axle housings
    box(-197,40,24,252,84,74,'metal');                                        // trailer body
    for (let x=-185;x<55;x+=16) line([x,43,98],[x,121,98],'#5f7898',.6);
    for (let x=-195,k=0;x<52;x+=14,k++) line([x,46,98.2],[Math.min(x+12,53),46,98.2],k%2?SHINE:red,2.4);   // reflective tape
    line([-197,114,98],[55,114,98],red,1.2);
    for (const [u,w] of [[-160,30],[-122,18]]) line([u,98,98],[u+w,98,98],white,2);
    for (const x of [-182,-150]) wheel(x,16,97,16);
    box(-200,4,95,3,22,4,'black');                                            // mud flap
    // Air lines from the back of the cab to the trailer nose.
    path([[78,72,60],[68,66,62],[58,80,62],[56,92,60]],'#e04a5f',1.2);
    path([[78,70,66],[66,62,68],[57,76,68],[56,88,66]],'#6f9bd0',1.2);
    // Exhaust stacks behind the cab, then the cab and hood.
    for (const z of [30,88]) { box(76,40,z,5,104,5,'metal',.8); line([78,64,z+5],[78,104,z+5],white,1); }
    for (const x of [20,54]) wheel(x,16,95,16);
    box(85,38+idle,28,58,62,66,'red');                                        // cab
    const F=[[85,100+idle,30],[124,100+idle,30],[143,100+idle,30],[124,120+idle,32],[85,121+idle,32]];
    path([[85,100+idle,94],[143,100+idle,94],[124,120+idle,92],[85,121+idle,92]],'#fa7183',1,'#6f2034');
    path([[143,100+idle,30],[143,100+idle,94],[124,120+idle,92],[124,120+idle,32]],'#fa7183',1,'#ae3148');
    path([[85,121+idle,32],[124,120+idle,32],[124,120+idle,92],[85,121+idle,92]],'#fa7183',1,'#ae3148');
    for (const z of [48,62,76]) bulb(132,111+idle,z,warm,7);
    path([[143,80+idle,34],[143,80+idle,88],[143,97+idle,86],[143,97+idle,36]],'#b7d6ed',.9,'#314a65');  // windshield
    line([143,80+idle,61],[143,97+idle,61],'#0b1424',2);
    path([[102,76+idle,94],[138,76+idle,94],[138,96+idle,94],[108,96+idle,94]],'#b7d6ed',.9,'#314a65'); // door glass
    path([[100,42+idle,94],[140,42+idle,94],[140,98+idle,94],[100,98+idle,94]],'#fa7183',.8);           // door
    box(95,22,90,34,4,8,'metal',.7); box(97,30,90,30,3,6,'metal',.7);         // steps
    box(72,18,92,26,16,9,'metal',.8); line([73,31,101],[97,31,101],white,1.2); // fuel tank
    box(143,38+idle,34,47,40,54,'red');                                       // hood
    for (let z=40;z<84;z+=4) line([190,44+idle,z],[190,74+idle,z],'#c9d6e8',.8);
    box(190,28,30,7,12,62,'metal');                                           // bumper
    box(146,32,90,36,5,9,'black',.8);                                         // fender
    wheel(165,16,96,16);
    box(140,84+idle,96,3,14,2,'black',.7); line([139,86+idle,95],[132,88+idle,94],steel,1.2);  // mirror
    for (const z of [38,82]) bulb(191,54+idle,z,white,20);
    glow(240,0,60,70,white,.38,.24);
    bulb(55,122,98,warm,7); bulb(-70,46,98,warm,6); bulb(-196,118,98,red,9); bulb(-196,20,98,red,7);
    // Exhaust from the stacks at idle, drifting back over the trailer.
    for (let k=0;k<4;k++) {
      const ph=(t*.32+k/4)%1;
      glow(78-ph*26,146+ph*44,88-ph*6,6+ph*18,'#9fb2cb',.9,.2*(1-ph)*Math.min(1,ph*6));
    }
    // The driver walks the pre-trip: flashlight on the steer tire, clipboard in hand.
    const sweep=Math.sin(t*.85), DX=150, DZ=126, da=-Math.PI/2+.62;
    const spot=[163+6*sweep,18+3*Math.cos(t*.85),97];
    const drv=POSE.lean(.55);
    drv.hands[1]=local(DX,DZ,da,56,0,[DX+6+2*sweep,26,DZ-12]); drv.hands[0]=[.15,-.12,.56]; drv.reach=1;
    const d=person(DX,DZ,da,56,drv,KITS.driver);
    path([d.hands[1],[spot[0]-5,spot[1]+4,spot[2]],[spot[0]+5,spot[1]-4,spot[2]]],null,0,'rgba(220,236,255,.1)');
    glow(...spot,16,white,.8,.5);
    disc(d.hands[1],2,white);
    box(d.hands[0][0]-4,d.hands[0][1]-5,d.hands[0][2]-3,8,10,1,'glass',.6);
    // A spotter at the back of the trailer waves the lane clear with lit wands.
    const SX=-214, SZ=126, sa=.42, w=Math.sin(t*2.3), spt=POSE.stand();
    spt.hands=[[.1,-.2,.66-.17*w],[.1,.2,.66+.17*w]];
    const sp=person(SX,SZ,sa,56,spt,KITS.hivis);
    const f=[Math.cos(sa),0,Math.sin(sa)];
    sp.hands.forEach((h,k)=>{
      const lean=(k?1:-1)*.5*(k?w:-w), end=v3.add(h,[f[0]*5-Math.sin(sa)*lean*6,13,f[2]*5+Math.cos(sa)*lean*6]);
      line(h,end,'#ff8a5c',3.4); line(h,end,'#ffd2b8',1.2);
      glow(...end,14,'#ff7a5c',.9,.5);
    });
  }

  const scenes=[warehouse,manufacturing,construction,railshop,grocery,transportation];
  let selected=0, clock=0, last=0, raf=0, inView=false, ready=false;
  function paint() {
    base(clock);
    scenes[selected](clock);
  }
  function resize() {
    const width=canvas.clientWidth;
    if (!width) return;
    const raster=Math.max(600,Math.round(Math.min(1450,width*Math.min(lowPower?1.2:2,window.devicePixelRatio || 1))));
    if (ready && canvas.width===raster) return;
    canvas.width=raster;
    canvas.height=Math.round(raster*510/840);
    ctx.setTransform(raster/840,0,0,canvas.height/510,0,0);
    ready=true;
    paint();
  }
  function draw(ms) {
    if (!last || ms-last >= (lowPower?64:40)) {
      if (last) clock+=Math.min(.1,(ms-last)/1000);
      last=ms;
      paint();
    }
    raf=requestAnimationFrame(draw);
  }
  function sync() {
    if (inView && !document.hidden && !reduce.matches && ready) {
      if (!raf) { last=0; raf=requestAnimationFrame(draw); }
    } else {
      cancelAnimationFrame(raf); raf=0;
    }
  }
  // js/film.js listens for these to wipe between plates and to keep the reel in step.
  const tell=(type,detail)=>document.dispatchEvent(new CustomEvent(type,{detail}));
  function choose(n,source='user') {
    if (n===selected) return;
    tell('trades:before',{from:selected,to:n,source});
    selected=n;
    controls.forEach((button,i)=>button.setAttribute('aria-pressed', String(i===n)));
    const name=controls[n].textContent.replace(/^\s*\d+\s*/,'');
    caption.textContent='Fig. 03.0'+(n+1)+' — '+name;
    clock=0; last=0;
    if (!ready) resize();
    paint();
    tell('trades:after',{index:n,source});
    if (!reduce.matches && canvas.animate && !document.documentElement.classList.contains('film')) {
      canvas.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
        {duration:470,easing:'cubic-bezier(.2,.7,.25,1)'});
    }
  }
  controls.forEach((button,i)=>{
    button.addEventListener('click',()=>choose(i));
    button.addEventListener('keydown',e=>{
      const n=controls.length;
      const next={ArrowDown:(i+1)%n,ArrowRight:(i+1)%n,ArrowUp:(i+n-1)%n,ArrowLeft:(i+n-1)%n,Home:0,End:n-1}[e.key];
      if (typeof next==='number') { e.preventDefault(); controls[next].focus(); choose(next); }
    });
  });
  new IntersectionObserver(entries=>{
    inView=entries[0].isIntersecting;
    if (inView) resize();
    sync();
  }).observe(canvas);
  new ResizeObserver(()=>{if (inView) resize();}).observe(canvas.parentElement);
  document.querySelector('.trades').classList.add('ready');
  window.CIU_TRADES={choose:(n,source)=>choose(n,source),get index(){return selected;},count:scenes.length,canvas};
  document.addEventListener('visibilitychange',sync);
  reduce.addEventListener('change',sync);
})();
