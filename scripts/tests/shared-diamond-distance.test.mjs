import assert from 'node:assert/strict';
import test from 'node:test';
import {insideSharedNode} from '../shared-node-crossing.mjs';

function permitted(type,kind,box,point,actual=false){
 const model={type,composition:{direction:'RIGHT',fontProfile:'ppt-readable'},nodes:[{id:'shared',kind}]};
 const layout={nodes:[{id:'shared',...box}]};
 return insideSharedNode(model,layout,{from:'shared',to:'a'},{from:'shared',to:'b'},point,{actual});
}

test('wide and tall decision tips do not stretch the physical 3px connection allowance',()=>{
 for(const actual of[false,true]){
  const wide={x:100,y:200,width:248,height:90};
  for(const offset of[0,2.99,3,3.01,6]){
   assert.equal(permitted('activity','decision',wide,{x:348+offset,y:245},actual),offset<=3);
  }
  const tall={x:100,y:200,width:90,height:248};
  for(const offset of[0,2.99,3,3.01,6]){
   assert.equal(permitted('flowchart','decision',tall,{x:145,y:448+offset},actual),offset<=3);
  }
 }
});

test('the original interior and actual sloping diamond boundary remain valid connections',()=>{
 const box={x:100,y:200,width:248,height:90};
 for(const actual of[false,true]){
  for(const point of[{x:224,y:245},{x:224,y:200},{x:348,y:245},{x:286,y:222.5}]){
   assert.equal(permitted('activity','decision',box,point,actual),true);
  }
 }
});

test('milestone sloping-edge clearance uses the same physical 3px rule in source and DOM coordinates',()=>{
 const delta=2.99/Math.sqrt(2),point={x:113.5+delta,y:210.5-delta};
 assert.equal(permitted('gantt','milestone',{x:100,y:200,width:18,height:30},point),true);
 assert.equal(permitted('gantt','milestone',{x:100,y:206,width:18,height:18},point,true),true);
 assert.equal(permitted('gantt','milestone',{x:100,y:200,width:18,height:30},{x:121.01,y:215}),false);
});
