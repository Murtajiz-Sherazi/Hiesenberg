import { repository } from "@/infrastructure/jsonFileRepository";
import { getConversation } from "@/application/conversations";
import { decideProtectedAction } from "@/application/protectedActions";
import { evaluateAIActionPermission } from "@/ai/permissions";

export async function applyConversationApproval(threadId:string,requestId:string,message:string) {
  const input=message.trim().toLowerCase().replace(/[.!]+$/g,"").replace(/[,\s]+/g," ");
  const yes=/^(?:yes(?: (?:please|save it|save the plan|apply it|do it|approve it))?|approve(?: it| the plan)?|save (?:it|the plan))$/.test(input);
  const no=/^(?:no(?: thanks)?|reject(?: it| the plan)?|don't save it|do not save it)$/.test(input);
  if(!yes&&!no)return;
  return repository.runTransaction!(async()=>{
    const thread=await getConversation(threadId),last=thread.messages.filter(m=>m.role==="assistant"&&m.status==="sent").at(-1);
    const pending=last?.actions?.filter(a=>a.status==="approval_required"&&a.approvalId&&a.proposalDigest);
    if(!last||!pending?.length)return;
    if(yes&&pending.some(a=>evaluateAIActionPermission(a.action).risk!=="low"))return {message:"That proposal includes a protected change. Please review and verify it in the website Approvals panel. Never send your Golden Key here.",actions:[]};
    const results=[];
    for(const item of pending){
      const approval=await repository.getApproval(item.approvalId!);
      if(approval?.conversationId!==threadId||approval.proposalMessageId!==last.id.replace(/:reply$/,""))return;
      const decided=await decideProtectedAction(item.approvalId!,yes?"approved":"rejected","Owner decision in linked conversation",yes?{threadId,requestId,sourceMessageId:approval.proposalMessageId,digest:item.proposalDigest!}:undefined);
      if(decided.status!== (yes?"approved":"rejected"))throw Error("This proposal expired. Ask for a refreshed proposal; no changes were applied.");
      results.push({action:item.action,status:"executed" as const,objectId:decided.executionObjectId,message:yes?"Approved and saved.":"Proposal rejected; managed records unchanged."});
    }
    return {message:yes?"Saved the exact changes you approved. I’ll use that plan when we discuss progress and follow up.":"Understood. I haven’t applied those changes. We can revise the proposal or leave it.",actions:results};
  });
}
