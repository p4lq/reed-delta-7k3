// Reed Delta | battle.training S3 | original standalone controller
(() => {
  'use strict';
  const F = 65536, TURN = 4096 / (2 * Math.PI);
  const angle = (dx, dy) => Math.round(Math.atan2(dy, dx) * TURN) & 4095;
  const delta = (a, b) => ((a - b + 2048) & 4095) - 2048;
  const clip = v => Math.max(-F, Math.min(F, Math.round(v)));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / F;
  let W, H, pass, spec, points, roles, home, foe, cache;

  // Reverse wave, starting anywhere safely inside the scoring circle.
  // No diagonal links through building corners. One shared map per point.
  function wave(p) {
    const N = W * H, q = new Int32Array(N), cost = new Uint16Array(N);
    cost.fill(65535);
    let n = 0;
    const x = p.x / F, y = p.y / F, r = Math.max(1, p.radius / F - 1.6);
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(H - 1, y + r); j++) {
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(W - 1, x + r); i++) {
        const k = j * W + i;
        if (pass[k] && (i+.5-x)**2 + (j+.5-y)**2 <= r*r) {
          cost[k] = 0;
          q[n++] = k;
        }
      }
    }
    if (!n) { const k = (y|0)*W+(x|0); q[n++] = k; cost[k] = 0; }
    for (let i=0; i<n; i++) {
      const k=q[i], v=cost[k]+1, col=k%W;
      if (col && pass[k-1] && cost[k-1]>v) { cost[k-1]=v; q[n++]=k-1; }
      if (col+1<W && pass[k+1] && cost[k+1]>v) { cost[k+1]=v; q[n++]=k+1; }
      if (k>=W && pass[k-W] && cost[k-W]>v) { cost[k-W]=v; q[n++]=k-W; }
      if (k+W<N && pass[k+W] && cost[k+W]>v) { cost[k+W]=v; q[n++]=k+W; }
    }
    return cost;
  }

  function hello(h) {
    W=h.map.width; H=h.map.height; spec=h.rules.units;
    pass=new Uint8Array(W*H);
    for(let i=0;i<pass.length;i++) pass[i]=h.rules.terrainSpeed[h.map.terrain[i]]>0 ? 1 : 0;
    const spawn = i => ({x:h.map.spawns[i][0]*F,y:h.map.spawns[i][1]*F});
    home=spawn(h.side); foe=spawn(1-h.side);
    points=h.objectives.map((p,i)=>({...p, idx:i, field:wave(p)}));
    points.sort((a,b)=>b.weight-a.weight || dist(a,home)-dist(b,home));
    roles={}; cache={};
    let scout=0;
    for(const u of h.units) {
      const wing=u.kind==='scout' && points.length>1;
      roles[u.id]=wing ? points[1+(scout++%(points.length-1))] : points[0];
      cache[u.id]={jam:0, back:0, turn:1, hold:false};
    }
  }

  // Look a few steps down the gradient. Keep the next bend in sight.
  function waypoint(u,p) {
    const f=p.field;
    let x=u.x>>16,y=u.y>>16,k=x+y*W;
    let ax=x+.5, ay=y+.5;
    for(let step=0;step<6 && f[k];step++) {
      const candidates=[k-1,k+1,k-W,k+W];
      let best=k, low=Infinity;
      for(let j=0;j<4;j++) {
        const t=candidates[j];
        if (f[t]>=f[k] || !pass[t] || Math.abs(t%W-x)>1) continue;
        const tx=t%W, ty=(t/W)|0;
        const value=(p.x/F-tx-.5)**2 + (p.y/F-ty-.5)**2;
        if(value<low) {low=value;best=t;}
      }
      if(best===k) break;
      x=best%W;y=(best/W)|0;k=best;
      const dx=x+.5-u.x/F,dy=y+.5-u.y/F;
      let clear=true;
      for(let i=1;i<=step*3+3;i++) {
        const t=i/(step*3+3);
        if (!pass[((u.y/F+dy*t)|0)*W+((u.x/F+dx*t)|0)]) {clear=false;break;}
      }
      if(!clear) break;
      ax=x+.5;ay=y+.5;
    }
    return {x:ax*F,y:ay*F};
  }

  function drive(u,p,o,r,c) {
    const d=dist(u,p), radius=p.radius/F;
    c.hold=d<radius-(c.hold ? .2 : 1.0);
    if(c.hold) {
      r.throttle=0;
      const face=angle(foe.x-u.x,foe.y-u.y);
      r.steer=clip(delta(face,u.heading)*F/spec[u.kind].turnRate);
      c.jam=0;c.back=0;
      return;
    }
    c.jam=u.blocked ? c.jam+1 : Math.max(0,c.jam-2);
    if(c.jam>=5 && !c.back) {
      c.back=12;
      c.turn=-c.turn;
      c.jam=0;
    }
    if(c.back>0) {
      r.throttle=-F;
      r.steer=c.turn*F;
      c.back--;
      return;
    }
    const dest=waypoint(u,p);
    let aim=angle(dest.x-u.x,dest.y-u.y);
    for(const v of o.units) {
      if(!v.alive || v.id===u.id || dist(u,v)>2.55) continue;
      const diff=delta(angle(v.x-u.x,v.y-u.y),aim);
      if(Math.abs(diff)<530) aim+=diff>=0 ? -420 : 420;
    }
    const diff=delta(aim,u.heading);
    r.steer=clip(diff*F/spec[u.kind].turnRate);
    r.throttle=clip(F*Math.max(0,1-(Math.abs(diff)/860)**2)*Math.min(1,(d-radius+.6)/2.8+.25));
  }

  function aim(u,p,o,r) {
    const gun=spec[u.kind].gun;
    let top=-Infinity, target=null;
    for(const v of o.contacts) {
      if(v.kind==='drone' && !gun.antiAir) continue;
      const d=dist(u,v);
      const value=(d*F<gun.maxRange?50:0)+(v.seenBy.includes(u.id)?16:0)
        +(dist(v,p)<p.radius/F+2?9:0)+(v.kind==='mbt'?7:0)-d*.72-9*v.hpFrac/F;
      if(value>top) {top=value;target=v;}
    }
    if(!target) {r.aimAt=[foe.x,foe.y];return;}
    const v=target, d=dist(u,v), lead=d*F/gun.shellSpeed;
    const dx=v.x-u.x+Math.round(lead*v.speed*Math.cos(v.heading/TURN));
    const dy=v.y-u.y+Math.round(lead*v.speed*Math.sin(v.heading/TURN));
    r.aimAt=[u.x+dx,u.y+dy];
    if(u.reload>0 || u.ammo===0 || d*F>gun.maxRange) return;
    if(Math.abs(delta(angle(dx,dy),u.turret))>gun.aimTolerance) return;
    for(const a of o.units) {
      if(!a.alive || u.id===a.id) continue;
      const x=a.x-u.x, y=a.y-u.y, t=(dx*x+dy*y)/(dx*dx+dy*dy);
      if(t>0 && t<1.04 && Math.hypot(x-dx*t,y-dy*t)<spec[a.kind].radius+.15*F) return;
    }
    r.fire=r.aimAt;
  }

  function tick(o) {
    if(!o.canMove) return {units:[]};
    const units=[];
    for(const u of o.units) {
      if(!u.alive) continue;
      let p=roles[u.id];
      const center=points[0];
      if(p!==center && o.objectives[center.idx].owner===o.side && o.score[o.side]<o.score[1-o.side]) {
        // Try to flip an enemy flank when the centre cannot erase a deficit.
        for(const v of points) if(o.objectives[v.idx].owner===1-o.side && dist(u,v)<dist(u,p)) p=v;
      }
      const r={id:u.id};
      drive(u,p,o,r,cache[u.id]);
      aim(u,p,o,r);
      units.push(r);
    }
    return {units};
  }
  globalThis.controller={draft(){return ['mbt','mbt','scout','scout'];},hello,tick};
})();
