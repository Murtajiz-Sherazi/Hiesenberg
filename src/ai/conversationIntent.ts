// Current user instructions grant write scope. Model proposals and stored history never grant it.
export function conversationMutationScope(message: string): ReadonlySet<string> {
  const allowed = new Set<string>();
  const clean = message.toLowerCase().replace(/```[\s\S]*?```|`[^`]*`|"[^"\n]*"|(?:^|\s)'[^'\n]+'/g, " ").replace(/^>.*$/gm, " ");
  const clauses = clean.split(/[;\n]|\.\s+|\band\s+(?:then\s+)?(?=(?:please\s+)?(?:create|add|make|save|capture|remember|update|change|edit|rename|delete|remove|complete|mark|start|reopen|resume|block|research)\b)/);
  for (let clause of clauses) {
    clause=clause.trim().replace(/^(?:(?:okay|ok|perfect|sounds good|yes|great)[,:\s]+)+/i,"");
    clause = clause.trim().replace(/^(?:please\s+|(?:can|could|would|will) you\s+(?:please\s+)?|i (?:want|need) you to\s+|go ahead and\s+)/, "");
    if (/^(?:do not|don't|dont|never|stop|how|what|why|when|where|should|tell|show|explain|summari[sz]e|give|update\s+(?:me|us|on|about))\b/.test(clause)) continue;
    const create = /^(?:create|add|make|set up|save|record|log|capture)\b/.test(clause);
    const target = clause.replace(/^(?:create|add|make|set up|save|record|log|capture|update|change|edit|rename|delete|remove|complete|finish|mark|start|reopen|resume|block|pause|hold|set)\s+/, "").replace(/^(?:(?:a|an|the|my|this|that|new|existing|current)\s+)*/, "");
    const goal = /^goals?\b/.test(target), mini = /^(?:mini[ -]?goals?|milestones?)\b/.test(target), task = /^tasks?\b/.test(target);
    if (create) {
      if (goal || /^as (?:a )?goal\b/.test(target) || /^(?:this|that|it)\s+(?:into\s+)?(?:a\s+)?goal\b/.test(target)) allowed.add("create_goal");
      if (mini) allowed.add("create_mini_goal");
      if (task) allowed.add("create_task");
      if (/^ideas?\b/.test(target)) allowed.add("create_idea");
      if (/^(?:inbox|notes?|thoughts?)\b/.test(target) || /\b(?:to|in|into) (?:my |the )?inbox\b/.test(target)) allowed.add("capture_inbox_item");
      if (/^memor(?:y|ies)\b/.test(target)) allowed.add("create_memory");
      if (/^decisions?\b/.test(target)) allowed.add("create_decision");
      if (/^patterns?\b/.test(target)) allowed.add("create_pattern");
      if (/^notifications?\b/.test(target)) allowed.add("create_notification");
      if (/^research\s+findings?\b/.test(target)) allowed.add("add_research_finding");
      else if (/^research\s+sources?\b/.test(target)) allowed.add("add_research_source");
      else if (/^research\b/.test(target)) allowed.add("create_research_project");
      // Nested records must be requested, rather than inferred from merely mentioning a goal.
      if (goal && /\bwith\s+(?:mini[ -]?goals?|milestones?|tasks?)\b/.test(clause)) {
        if (/\b(?:mini[ -]?goals?|milestones?)\b/.test(clause)) allowed.add("create_mini_goal");
        if (/\btasks?\b/.test(clause)) allowed.add("create_task");
      }
    }
    if (/^set\s+(?:a|my|the)\s+goal\b/.test(clause) && !/\b(?:deadline|date|priority|status|complete)\b/.test(clause)) allowed.add("create_goal");
    if (/^remember\s+(?:that|this|my|i|we)\b/.test(clause)) allowed.add("create_memory");
    if (/^(?:note|write)\s+(?:this|that|it)\s+down\b/.test(clause)) allowed.add("capture_inbox_item");
    if (/^research\s+\S/.test(clause)) allowed.add("create_research_project");
    if (/^(?:update|change|edit|rename|set)\b/.test(clause)) {
      if (goal) allowed.add("update_goal");
      if (mini) allowed.add("update_mini_goal");
      if (task) allowed.add("update_task");
      if (/^(?:ui |interface |display |assistant |motion |timezone|theme|preferences?)/.test(target)) allowed.add("set_ui_preference");
    }
    if (/^(?:delete|remove)\b/.test(clause) && /^(?:goals?|mini[ -]?goals?|milestones?|tasks?|ideas?|inbox|notes?|research|decisions?|memor(?:y|ies)|patterns?|notifications?)\b/.test(target)) allowed.add("delete_data");
    if (/^(?:complete|finish|mark)\b/.test(clause)) {
      if (goal && (/^(?:complete|finish)\b/.test(clause) || /\b(?:complete|completed|done)\b/.test(target))) allowed.add("complete_goal");
      if (task && (/^(?:complete|finish)\b/.test(clause) || /\b(?:complete|completed|done)\b/.test(target))) allowed.add("complete_task");
      if (/^research\b/.test(target)) allowed.add("complete_research_project");
    }
    if (task && /^start\b/.test(clause)) allowed.add("start_task");
    if (task && /^block\b/.test(clause)) allowed.add("block_task");
    if (goal && /^reopen\b/.test(clause)) allowed.add("reopen_goal");
    if (goal && /^resume\b/.test(clause)) allowed.add("resume_goal");
    if (goal && /^(?:pause|hold)\b/.test(clause)) allowed.add("put_goal_on_hold");
  }
  return allowed;
}
export function isReadAction(action: string) { return /^(?:get_|list_)/.test(action); }
