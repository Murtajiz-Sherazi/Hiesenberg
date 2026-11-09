const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createLoader}=require('./test-loader.cjs');
test('Workers AI accepts native and chat-completion replies, including structured review JSON',()=>{
 const {workersAIText}=createLoader()('src/ai/workersAIResponse.ts');
 const review='{"send":true,"topic":"goal","urgency":"normal","message":"How is progress?"}';
 assert.equal(workersAIText({response:review}),review);
 assert.equal(workersAIText({id:'production-shape',object:'chat.completion',choices:[{message:{role:'assistant',content:review}}]}),review);
 assert.equal(workersAIText({choices:[{message:{content:[{type:'text',text:review}]}}]}),review);
 assert.equal(workersAIText({response:'',choices:[{message:{content:review}}]}),review);
 for(const invalid of [null,{}, {response:''},{choices:[]},{choices:[{message:{content:null,tool_calls:[{name:'create_goal'}]}}]}]) assert.equal(workersAIText(invalid),undefined);
});
