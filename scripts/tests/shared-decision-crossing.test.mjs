import assert from 'node:assert/strict';
import test from 'node:test';
import {bridgeAwarePath} from '../one-screen-gantt-router.mjs';
import {insideSharedNode} from '../shared-node-crossing.mjs';
import {straightContact} from '../straight-contact.mjs';

const diamond = {id:'decision', x:117, y:588.8, width:248, height:90};
const incoming = {id:'result', from:'request', to:diamond.id};
const outgoing = {id:'retry', from:diamond.id, to:'budget'};
const input = {type:'flowchart', composition:{direction:'DOWN'}, nodes:[{id:diamond.id, kind:'decision'}]};
const layout = {nodes:[diamond]};
const from = {x:368, y:656.3}, to = {x:368, y:681.8};
const otherPath = [[290.6,660.8], [385,660.8], [385,677.3], [569.5,677.3]].map(([x,y])=>({x,y}));
const condition = {x:393,y:666.8,width:164.5,height:21};
const inside = (_id, p) => insideSharedNode(input,layout,incoming,outgoing,p);

function options(points, obstacles) {
  return {
    width:1896, height:919, obstacles, bridgeObstacles:obstacles,
    currentEdge:incoming, sourceEdges:new Map([incoming,outgoing].map(e=>[e.id,e])),
    nodeMap:new Map([[diamond.id,diamond]]), oldEdges:[{id:outgoing.id,points,labels:[]}], oldBridges:[],
    initialDirection:'V', finalDirection:'V', allowSharedBridges:false, protectActualMask:true,
    maskHistoryAware:true, maskPrefixAware:true, heuristicWeight:1, parallelClearance:0, crossingCost:16,
    budget:{expanded:0,limit:300000,localLimit:64000,routeCalls:0,routeCallLimit:160,
      edgeCalls:0,edgeCallLimit:160,gridPrepCells:0,gridPrepLimit:16000000,deadline:Date.now()+10000},
  };
}
function intersections(path,peer) {
  const result=[];
  for(let i=1;i<path.length;i++) for(let j=1;j<peer.length;j++){
    const hit=straightContact(path[i-1],path[i],peer[j-1],peer[j]);
    if(hit?.kind==='proper') result.push(hit.point);
  }
  return result;
}
test('two branches of one decision still need a bridge outside its actual outline',()=>{
  const obstacles=[diamond,condition].map(r=>({x:r.x-2,y:r.y-2,width:r.width+4,height:r.height+4}));
  const unguarded=bridgeAwarePath(from,to,options(otherPath,obstacles));
  const collision=intersections(unguarded,otherPath);
  assert.equal(collision.length,1);
  assert.equal(inside(outgoing.id,collision[0]),false);
  const guarded=bridgeAwarePath(from,to,{...options(otherPath,obstacles),sharedPointAllowed:inside});
  assert.ok(guarded);
  assert.equal(intersections(guarded,otherPath).filter(p=>!inside(outgoing.id,p)).length,0);
});
test('the interior of a shared decision remains a legitimate connection',()=>{
  const center={x:diamond.x+diamond.width/2,y:diamond.y+diamond.height/2};
  const peer=[{x:center.x,y:center.y-20},{x:center.x,y:center.y+20}];
  assert.equal(inside(outgoing.id,center),true);
  const path=bridgeAwarePath({x:center.x-25,y:center.y},{x:center.x+25,y:center.y},
    {...options(peer,[]),initialDirection:'H',finalDirection:'H',sharedPointAllowed:inside});
  assert.equal(path.length,2);
});
