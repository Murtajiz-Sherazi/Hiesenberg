import { hasCapability } from "@/lib/accounts/context";
import { repository } from "@/infrastructure/jsonFileRepository";
import { HeisenbergService } from "@/application/heisenbergService";
import { getInsights } from "@/application/insights";
import { evaluateGoalAccountability } from "@/domain/accountabilityEngine";
const service = new HeisenbergService(repository);
export async function getDashboard() {
  return repository.runTransaction!(async () => {
    const insights = await getInsights();
    const goals = await Promise.all(insights.details.map(async item => ({ ...item.goal,
      progress: item.progress.progressPercent, pressure: item.accountability.pressure,
      miniGoals: await Promise.all((await service.listMiniGoals(item.goal.id)).map(async mini => { const tasks = await service.listTasksByMiniGoal(mini.id); return { ...mini, tasks, pressure: evaluateGoalAccountability({...item.goal, targetDate: mini.targetDate || item.goal.targetDate}, tasks).pressure }; })),
    })));
    return { goals, inbox: await service.listInboxItems(), ideas: await service.listIdeas(),
      research: hasCapability("research.read") ? await repository.listResearchProjects() : [], decisions: await repository.listDecisions(),
      patterns: await service.listPatterns(), memories: hasCapability("memory.read") ? await service.listMemories() : [],
      overallProgress: insights.overallProgress, overallPressure: insights.overallPressure };
  });
}
