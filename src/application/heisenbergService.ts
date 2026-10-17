import { invalidServiceInput } from "../domain/inputValidation";
import type {



  Activity,



  AIMemory,



  ApprovalRequest,

  AuditEvent,



  ApprovalStatus,



  Commitment,



  Decision,



  Experiment,



  Goal,



  GoalHealthSnapshot,



  Idea,



  InboxItem,



  Intervention,



  MiniGoal,



  Notification,



  Override,



  Pattern,



  Proof,



  ProofVerificationStatus,



  RecoveryRecord,



  ResearchFinding,



  ResearchProject,



  ResearchSource,



  SecurityEvent,



  SystemSetting,



  Task,



  TaskStatus,



} from "../domain/entities";



import {



  evaluateGoalAccountability,



  type GoalAccountabilityResult,



} from "../domain/accountabilityEngine";



import {



  computeGoalProgress,



  computeGoalProgressSummary,



} from "../domain/progressEngine";



import type { HeisenbergRepository } from "../domain/repository";



export class ValidationError extends Error {



  constructor(message: string) {



    super(message);



    this.name = "ValidationError";



  }



}



export class NotFoundError extends Error {



  constructor(message: string) {



    super(message);



    this.name = "NotFoundError";



  }



}



export class ConflictError extends Error {



  constructor(message: string) {



    super(message);



    this.name = "ConflictError";



  }



}



export class HeisenbergService {



  constructor(



    private readonly repository: HeisenbergRepository



  ) {
      return new Proxy(this, {
        get(target, key, receiver) {
          const value = Reflect.get(target, key, receiver);
          return typeof value === "function"
            ? (...args: unknown[]) => {
              const invalid = invalidServiceInput(String(key), args);
              if (invalid) throw new ValidationError(invalid);
              const execute = async () => {
                const before = key === "completeTask" ? await repository.getTask(String(args[0])) : undefined;
                const result = await value.apply(target, args);
                const eventTypes: Record<string, AuditEvent["type"]> = {
                  createGoal:"goal_created", updateGoal:"goal_updated", completeGoal:"goal_completed", reopenGoal:"goal_reopened",
                  createTask:"task_created", startTask:"task_started", completeTask:"task_completed", skipTask:"task_skipped",
                  cancelTask:"task_cancelled", blockTask:"task_blocked", addProof:"proof_added", createMemory:"memory_changed",
                  createPattern:"pattern_detected", createDecision:"decision_created", completeResearchProject:"research_updated",
                  createApproval:"approval_requested", changeTaskStatus:"other",
                };
                const eventType = eventTypes[String(key)];
                if (eventType && !(key === "completeTask" && before?.status === "completed")) {
                  await repository.createAuditEvent({id:target.id(),type:eventType,actor:"application",objectId:result?.id,result:"confirmed",
                    metadata:{method:String(key)},createdAt:target.now()});
                }
                return result;
              };
              return repository.runTransaction ? repository.runTransaction(execute) : execute();
            }
            : value;
        },
      });
  }



  private now(): string {



    return new Date().toISOString();



  }



  private id(): string {



    return crypto.randomUUID();



  }



  private cleanOptionalText(



    value?: string



  ): string | undefined {



    const cleaned = value?.trim();



    return cleaned



      ? cleaned



      : undefined;



  }



  private requireText(



    value: string,



    fieldName: string



  ): string {



    const cleaned = value.trim();



    if (!cleaned) {



      throw new ValidationError(



      `${fieldName} is required.`



      );



    }



    return cleaned;



  }



  private validatePositiveNumber(



    value: number,



    fieldName: string



  ): void {



    if (



      !Number.isFinite(value) ||



      value <= 0



    ) {



      throw new ValidationError(



        `${fieldName} must be greater than 0.`



      );



    }



  }



  private validateOptionalDate(



    value: string | undefined,



    fieldName: string



  ): void {



    if (!value) {



      return;



    }



    const timestamp =



      new Date(value).getTime();



    if (!Number.isFinite(timestamp)) {



      throw new ValidationError(



        `${fieldName} must be a valid date.`



      );



    }



  }



  // ─────────────────────────────────────────────



  // Goals



  // ─────────────────────────────────────────────



  async createGoal(input: {



    name: string;



    description?: string;



    why?: string;



    category?: string;



    priority: Goal["priority"];



    targetDate?: string;



    expectedPace?: string;



    successCriteria?: string[];



    notes?: string;



  }): Promise<Goal> {



    const name = this.requireText(



      input.name,



      "Goal name"



    );



    this.validateOptionalDate(



      input.targetDate,



      "Goal target date"



    );



    const now = this.now();



    const goal: Goal = {



      id: this.id(),



      name,



      description:



        this.cleanOptionalText(



          input.description



        ),



      why: this.cleanOptionalText(



        input.why



      ),



      category:



        this.cleanOptionalText(



          input.category



        ),



      priority: input.priority,



      status: "active",



      targetDate: input.targetDate,



      expectedPace:



        this.cleanOptionalText(



          input.expectedPace



        ),



      successCriteria:



        input.successCriteria



          ?.map((item) => item.trim())



          .filter(Boolean),



      notes:



        this.cleanOptionalText(



          input.notes



        ),



      recoveryMode: "normal",



      createdAt: now,



      updatedAt: now,



    };



    return this.repository.createGoal(goal);



  }



  async getGoal(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.repository.getGoal(



        goalId



      );



    if (!goal) {



      throw new NotFoundError(



        `Goal "${goalId}" was not found.`



      );



    }



    return goal;



  }



  async listGoals(): Promise<Goal[]> {



    return this.repository.listGoals();



  }



  async updateGoal(



    goalId: string,



    input: Partial<



      Pick<



        Goal,



        | "name"



        | "description"



        | "why"



        | "category"



        | "priority"



        | "targetDate"



        | "expectedPace"



        | "successCriteria"



        | "notes"



        | "recoveryMode"



      >



    >



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (



      input.targetDate !== undefined



    ) {



      this.validateOptionalDate(



        input.targetDate,



        "Goal target date"



      );



    }



    const updated: Goal = {



      ...goal,



      name:



        input.name !== undefined



          ? this.requireText(



              input.name,



              "Goal name"



            )



          : goal.name,



      description:



        input.description !== undefined



          ? this.cleanOptionalText(



              input.description



            )



          : goal.description,



      why:



        input.why !== undefined



          ? this.cleanOptionalText(



              input.why



            )



          : goal.why,



      category:



        input.category !== undefined



          ? this.cleanOptionalText(



              input.category



            )



          : goal.category,



      priority:



        input.priority ??



        goal.priority,



      targetDate:



        input.targetDate !== undefined



          ? input.targetDate



          : goal.targetDate,



      expectedPace:



        input.expectedPace !== undefined



          ? this.cleanOptionalText(



              input.expectedPace



            )



          : goal.expectedPace,



      successCriteria:



        input.successCriteria !==



        undefined



          ? input.successCriteria



              .map((item) =>



                item.trim()



              )



              .filter(Boolean)



          : goal.successCriteria,



      notes:



        input.notes !== undefined



          ? this.cleanOptionalText(



              input.notes



            )



          : goal.notes,



      recoveryMode:



        input.recoveryMode ??



        goal.recoveryMode,



      updatedAt: this.now(),



    };



    return this.repository.updateGoal(



      updated



    );



  }



  async putGoalOnHold(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (goal.status === "dead") {



      throw new ValidationError(



        "Dead goals cannot be placed on hold."



      );



    }



    if (goal.status === "completed") {



      throw new ValidationError(



        "Completed goals must be reopened before being placed on hold."



      );



    }



    return this.repository.updateGoal({



      ...goal,



      status: "on_hold",



      updatedAt: this.now(),



    });



  }



  async resumeGoal(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (goal.status === "dead") {



      throw new ValidationError(



        "Dead goals cannot be resumed."



      );



    }



    if (goal.status === "completed") {



      throw new ValidationError(



        "Completed goals must be reopened instead."



      );



    }



    return this.repository.updateGoal({



      ...goal,



      status: "active",



      updatedAt: this.now(),



    });



  }



  async completeGoal(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (goal.status === "dead") {



      throw new ValidationError(



        "Dead goals cannot be completed."



      );



    }



    const tasks =



      await this.repository.listTasksByGoal(



        goalId



      );



    const progress =



      computeGoalProgress(tasks);



    if (!progress.isComplete) {



      throw new ValidationError(



        "Goal cannot be completed while required tasks remain incomplete."



      );



    }



    const now = this.now();



    return this.repository.updateGoal({



      ...goal,



      status: "completed",



      completedAt: now,



      updatedAt: now,



    });



  }



  async reopenGoal(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (



      goal.status !== "completed"



    ) {



      throw new ValidationError(



        "Only completed goals can be reopened."



      );



    }



    return this.repository.updateGoal({



      ...goal,



      status: "active",



      completedAt: undefined,



      updatedAt: this.now(),



    });



  }



  async markGoalDying(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (



      goal.status === "dead" ||



      goal.status === "completed"



    ) {



      throw new ValidationError(



        "Completed or dead goals cannot enter the dying state."



      );



    }



    return this.repository.updateGoal({



      ...goal,



      status: "dying",



      updatedAt: this.now(),



    });



  }



  async killGoal(



    goalId: string



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (goal.status === "dead") {



      return goal;



    }



    const now = this.now();



    const updated =



      await this.repository.updateGoal({



        ...goal,



        status: "dead",



        deadAt: now,



        updatedAt: now,



      });



    const tasks =



      await this.repository.listTasksByGoal(



        goalId



      );



    for (const task of tasks) {



      const proofs =



        await this.repository.listProofByTask(



          task.id



        );



      for (const proof of proofs) {



        await this.repository.deleteProof(



          proof.id



        );



      }



    }



    return updated;



  }



  async setGoalRecoveryMode(



    goalId: string,



    enabled: boolean



  ): Promise<Goal> {



    const goal =



      await this.getGoal(goalId);



    if (



      goal.status === "dead" ||



      goal.status === "completed"



    ) {



      throw new ValidationError(



        "Recovery Mode cannot be changed for completed or dead goals."



      );



    }



    return this.repository.updateGoal({



      ...goal,



      recoveryMode: enabled



        ? "recovery"



        : "normal",



      updatedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Mini-goals



  // ─────────────────────────────────────────────



  async createMiniGoal(input: {



    goalId: string;



    name: string;



    description?: string;



    targetDate?: string;



    expectedDurationDays?: number;



  }): Promise<MiniGoal> {



    const name = this.requireText(



      input.name,



      "Mini-goal name"



    );



    const goal =



      await this.getGoal(input.goalId);



    if (goal.status === "dead") {



      throw new ValidationError(



        "Mini-goals cannot be added to a dead goal."



      );



    }



    this.validateOptionalDate(



      input.targetDate,



      "Mini-goal target date"



    );



    if (



      input.expectedDurationDays !==



        undefined &&



      (!Number.isFinite(



        input.expectedDurationDays



      ) ||



        input.expectedDurationDays <= 0)



    ) {



      throw new ValidationError(



        "Expected duration must be greater than 0 days."



      );



    }



    const now = this.now();



    const miniGoal: MiniGoal = {



      id: this.id(),



      goalId: input.goalId,



      name,



      description:



        this.cleanOptionalText(



          input.description



        ),



      status: "active",



      targetDate: input.targetDate,



      expectedDurationDays:



        input.expectedDurationDays,



      createdAt: now,



      updatedAt: now,



    };



    return this.repository.createMiniGoal(



      miniGoal



    );



  }



  async getMiniGoal(



    miniGoalId: string



  ): Promise<MiniGoal> {



    const miniGoal =



      await this.repository.getMiniGoal(



        miniGoalId



      );



    if (!miniGoal) {



      throw new NotFoundError(



        `Mini-goal "${miniGoalId}" was not found.`



      );



    }



    return miniGoal;



  }



  async listMiniGoals(



    goalId: string



  ): Promise<MiniGoal[]> {



    await this.getGoal(goalId);



    return this.repository.listMiniGoalsByGoal(



      goalId



    );



  }



  async updateMiniGoal(



    miniGoalId: string,



    input: Partial<



      Pick<



        MiniGoal,



        | "name"



        | "description"



        | "targetDate"



        | "expectedDurationDays"



      >



    >



  ): Promise<MiniGoal> {



    const miniGoal =



      await this.getMiniGoal(



        miniGoalId



      );



    if (



      input.targetDate !== undefined



    ) {



      this.validateOptionalDate(



        input.targetDate,



        "Mini-goal target date"



      );



    }



    if (



      input.expectedDurationDays !==



        undefined &&



      (!Number.isFinite(



        input.expectedDurationDays



      ) ||



        input.expectedDurationDays <= 0)



    ) {



      throw new ValidationError(



        "Expected duration must be greater than 0 days."



      );



    }



    const updated: MiniGoal = {



      ...miniGoal,



      name:



        input.name !== undefined



          ? this.requireText(



              input.name,



              "Mini-goal name"



            )



          : miniGoal.name,



      description:



        input.description !== undefined



          ? this.cleanOptionalText(



              input.description



            )



          : miniGoal.description,



      targetDate:



        input.targetDate !== undefined



          ? input.targetDate



          : miniGoal.targetDate,



      expectedDurationDays:



        input.expectedDurationDays ??



        miniGoal.expectedDurationDays,



      updatedAt: this.now(),



    };



    return this.repository.updateMiniGoal(



      updated



    );



  }



  async completeMiniGoal(



    miniGoalId: string



  ): Promise<MiniGoal> {



    const miniGoal =



      await this.getMiniGoal(



        miniGoalId



      );



    const tasks =



      await this.repository.listTasksByMiniGoal(



        miniGoalId



      );



    const progress =



      computeGoalProgress(tasks);



    if (!progress.isComplete) {



      throw new ValidationError(



        "Mini-goal cannot be completed while required tasks remain incomplete."



      );



    }



    const now = this.now();



    return this.repository.updateMiniGoal({



      ...miniGoal,



      status: "completed",



      completedAt: now,



      updatedAt: now,



    });



  }



  async putMiniGoalOnHold(



    miniGoalId: string



  ): Promise<MiniGoal> {



    const miniGoal =



      await this.getMiniGoal(



        miniGoalId



      );



    return this.repository.updateMiniGoal({



      ...miniGoal,



      status: "on_hold",



      updatedAt: this.now(),



    });



  }



  async resumeMiniGoal(



    miniGoalId: string



  ): Promise<MiniGoal> {



    const miniGoal =



      await this.getMiniGoal(



        miniGoalId



      );



    if (



      miniGoal.status === "completed"



    ) {



      throw new ValidationError(



        "Completed mini-goals cannot be resumed."



      );



    }



    return this.repository.updateMiniGoal({



      ...miniGoal,



      status: "active",



      updatedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Tasks



  // ─────────────────────────────────────────────



  async createTask(input: {



    miniGoalId: string;



    owner?: "user" | "heisenberg";



    name: string;



    description?: string;



    weight: number;



    difficulty?: number;



    estimatedMinutes?: number;



    deadline?: string;



  }): Promise<Task> {



    const name = this.requireText(



      input.name,



      "Task name"



    );



    this.validatePositiveNumber(



      input.weight,



      "Task weight"



    );



    if (



      input.difficulty !== undefined



    ) {



      this.validatePositiveNumber(



        input.difficulty,



        "Task difficulty"



      );



    }



    if (



      input.estimatedMinutes !==



      undefined



    ) {



      this.validatePositiveNumber(



        input.estimatedMinutes,



        "Estimated minutes"



      );



    }



    this.validateOptionalDate(



      input.deadline,



      "Task deadline"



    );



    const miniGoal =



      await this.getMiniGoal(



        input.miniGoalId



      );



    const goal =



      await this.getGoal(



        miniGoal.goalId



      );



    if (goal.status === "dead") {



      throw new ValidationError(



        "Tasks cannot be added to a dead goal."



      );



    }



    if (



      miniGoal.status === "completed"



    ) {



      throw new ValidationError(



        "Tasks cannot be added to a completed mini-goal."



      );



    }



    const task: Task = {



      id: this.id(),



      miniGoalId:



        input.miniGoalId,



      owner: input.owner ?? "user",



      name,



      description:



        this.cleanOptionalText(



          input.description



        ),



      status: "not_started",



      weight: input.weight,



      difficulty: input.difficulty,



      estimatedMinutes:



        input.estimatedMinutes,



      deadline: input.deadline,



      createdAt: this.now(),



    };



    return this.repository.createTask(



      task



    );



  }



  async getTask(



    taskId: string



  ): Promise<Task> {



    const task =



      await this.repository.getTask(



        taskId



      );



    if (!task) {



      throw new NotFoundError(



        `Task "${taskId}" was not found.`



      );



    }



    return task;



  }



  async listTasksByMiniGoal(



    miniGoalId: string



  ): Promise<Task[]> {



    await this.getMiniGoal(



      miniGoalId



    );



    return this.repository.listTasksByMiniGoal(



      miniGoalId



    );



  }



  async listTasksByGoal(



    goalId: string



  ): Promise<Task[]> {



    await this.getGoal(goalId);



    return this.repository.listTasksByGoal(



      goalId



    );



  }



  async updateTask(



    taskId: string,



    input: Partial<



      Pick<



        Task,



        | "name"



        | "description"



        | "weight"



        | "difficulty"



        | "estimatedMinutes"



        | "deadline"



      >



    >



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);



    if (



      input.weight !== undefined



    ) {



      this.validatePositiveNumber(



        input.weight,



        "Task weight"



      );



    }



    if (



      input.difficulty !== undefined



    ) {



      this.validatePositiveNumber(



        input.difficulty,



        "Task difficulty"



      );



    }



    if (



      input.estimatedMinutes !==



      undefined



    ) {



      this.validatePositiveNumber(



        input.estimatedMinutes,



        "Estimated minutes"



      );



    }



    if (



      input.deadline !== undefined



    ) {



      this.validateOptionalDate(



        input.deadline,



        "Task deadline"



      );



    }



    const updated: Task = {



      ...task,



      name:



        input.name !== undefined



          ? this.requireText(



              input.name,



              "Task name"



            )



          : task.name,



      description:



        input.description !== undefined



          ? this.cleanOptionalText(



              input.description



            )



          : task.description,



      weight:



        input.weight ??



        task.weight,



      difficulty:



        input.difficulty ??



        task.difficulty,



      estimatedMinutes:



        input.estimatedMinutes ??



        task.estimatedMinutes,



      deadline:



        input.deadline !== undefined



          ? input.deadline



          : task.deadline,



    };



    return this.repository.updateTask(



      updated



    );



  }



  async startTask(



    taskId: string



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);



    if (



      task.status === "completed"



    ) {



      throw new ValidationError(



        "Completed tasks cannot be started again."



      );



    }



    if (



      task.status === "cancelled"



    ) {



      throw new ValidationError(



        "Cancelled tasks cannot be started."



      );



    }



    if (



      task.status === "skipped"



    ) {



      throw new ValidationError(



        "Skipped tasks cannot be started."



      );



    }



    const updatedTask: Task = {



      ...task,



      status: "in_progress",



      startedAt:



        task.startedAt ??



        this.now(),



      blockedAt: undefined,



      blockReason: undefined,



    };



    return this.repository.updateTask(



      updatedTask



    );



  }



  async completeTask(



    taskId: string



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);
    if (task.status === "completed") return task;



    if (



      task.status === "cancelled"



    ) {



      throw new ValidationError(



        "Cancelled tasks cannot be completed."



      );



    }



    if (



      task.status === "skipped"



    ) {



      throw new ValidationError(



        "Skipped tasks cannot be completed."



      );



    }



    const updatedTask: Task = {



      ...task,



      status: "completed",



      completedAt: this.now(),



      blockedAt: undefined,



      blockReason: undefined,



    };



    return this.repository.updateTask(



      updatedTask



    );



  }



  async blockTask(



    taskId: string,



    reason: string



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);



    if (



      task.status === "completed" ||



      task.status === "cancelled" ||



      task.status === "skipped"



    ) {



      throw new ValidationError(



        "Completed, cancelled, or skipped tasks cannot be blocked."



      );



    }



    const cleanReason =



      this.requireText(



        reason,



        "Block reason"



      );



    return this.repository.updateTask({



      ...task,



      status: "blocked",



      blockedAt: this.now(),



      blockReason: cleanReason,



    });



  }



  async skipTask(



    taskId: string



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);



    if (



      task.status === "completed"



    ) {



      throw new ValidationError(



        "Completed tasks cannot be skipped."



      );



    }



    const now = this.now();



    return this.repository.updateTask({



      ...task,



      status: "skipped",



      skippedAt: now,



      blockedAt: undefined,



      blockReason: undefined,



    });



  }



  async cancelTask(



    taskId: string



  ): Promise<Task> {



    const task =



      await this.getTask(taskId);



    if (



      task.status === "completed"



    ) {



      throw new ValidationError(



        "Completed tasks cannot be cancelled."



      );



    }



    const now = this.now();



    return this.repository.updateTask({



      ...task,



      status: "cancelled",



      cancelledAt: now,



      blockedAt: undefined,



      blockReason: undefined,



    });



  }



  async changeTaskStatus(



    taskId: string,



    status: TaskStatus



  ): Promise<Task> {



    switch (status) {



      case "not_started": {



        const task =



          await this.getTask(taskId);



        return this.repository.updateTask({



          ...task,



          status: "not_started",
          completedAt: undefined, startedAt: undefined, skippedAt: undefined, cancelledAt: undefined,



          blockedAt: undefined,



          blockReason: undefined,



        });



      }



      case "in_progress":



        return this.startTask(taskId);



      case "blocked":



        throw new ValidationError(



          "Blocking a task requires a reason."



        );



      case "completed":



        return this.completeTask(taskId);



      case "skipped":



        return this.skipTask(taskId);



      case "cancelled":



        return this.cancelTask(taskId);



    }



  }



  // ─────────────────────────────────────────────



  // Progress



  // ─────────────────────────────────────────────



  async getGoalProgress(



    goalId: string



  ) {



    await this.getGoal(goalId);



    const tasks =



      await this.repository.listTasksByGoal(



        goalId



      );



    return computeGoalProgress(tasks);



  }



  async getGoalProgressSummary(



    goalId: string



  ) {



    await this.getGoal(goalId);



    const [miniGoals, tasks] =



      await Promise.all([



        this.repository.listMiniGoalsByGoal(



          goalId



        ),



        this.repository.listTasksByGoal(



          goalId



        ),



      ]);



    return computeGoalProgressSummary(



      miniGoals,



      tasks



    );



  }



  // ─────────────────────────────────────────────



  // Accountability



  // ─────────────────────────────────────────────



  async getGoalAccountability(



    goalId: string



  ): Promise<GoalAccountabilityResult> {



    const goal =



      await this.getGoal(goalId);



    const tasks =



      await this.repository.listTasksByGoal(



        goalId



      );



    return evaluateGoalAccountability(



      goal,



      tasks



    );



  }



  async snapshotGoalHealth(



    goalId: string



  ): Promise<GoalHealthSnapshot> {



    const accountability =



      await this.getGoalAccountability(



        goalId



      );



    const snapshot: GoalHealthSnapshot = {



      id: this.id(),



      goalId,



      health:



        accountability.health,



      pressure:



        accountability.pressure,



      reasons: [



        ...accountability.reasons,



      ],



      createdAt: this.now(),



    };



    return this.repository.createGoalHealthSnapshot(



      snapshot



    );



  }



  async listGoalHealthHistory(



    goalId: string



  ): Promise<GoalHealthSnapshot[]> {



    await this.getGoal(goalId);



    return this.repository.listGoalHealthSnapshots(



      goalId



    );



  }



  // ─────────────────────────────────────────────



  // Proof



  // ─────────────────────────────────────────────



  async addProof(input: {



    taskId: string;



    type: Proof["type"];



    name?: string;



    location?: string;



    content?: string;



    description?: string;



  }): Promise<Proof> {



    await this.getTask(input.taskId);



    const proof: Proof = {



      id: this.id(),



      taskId: input.taskId,



      type: input.type,



      name:



        this.cleanOptionalText(



          input.name



        ),



      location:



        this.cleanOptionalText(



          input.location



        ),



      content:



        this.cleanOptionalText(



          input.content



        ),



      description:



        this.cleanOptionalText(



          input.description



        ),



      verificationStatus:



        "pending",



      createdAt: this.now(),



    };



    return this.repository.createProof(



      proof



    );



  }



  async getProof(



    proofId: string



  ): Promise<Proof> {



    const proof =



      await this.repository.getProof(



        proofId



      );



    if (!proof) {



      throw new NotFoundError(



        `Proof "${proofId}" was not found.`



      );



    }



    return proof;



  }



  async listTaskProof(



    taskId: string



  ): Promise<Proof[]> {



    await this.getTask(taskId);



    return this.repository.listProofByTask(



      taskId



    );



  }



  async setProofVerification(



    proofId: string,



    status: ProofVerificationStatus,



    reason?: string



  ): Promise<Proof> {



    const proof =



      await this.getProof(proofId);



    const now = this.now();



    const updated: Proof = {



      ...proof,



      verificationStatus: status,



      verificationReason:



        this.cleanOptionalText(reason),



      verifiedAt:



        status === "verified" ||



        status === "overridden"



          ? now



          : proof.verifiedAt,



      challengedAt:



        status === "challenged"



          ? now



          : proof.challengedAt,



    };



    return this.repository.updateProof(



      updated



    );



  }



  async deleteProof(



    proofId: string



  ): Promise<void> {



    await this.getProof(proofId);



    await this.repository.deleteProof(



      proofId



    );



  }



  // ─────────────────────────────────────────────



  // Activities



  // ─────────────────────────────────────────────



  async createActivity(input: {



    description: string;



    type: Activity["type"];



    goalId?: string;



    taskId?: string;



    startedAt?: string;



    completedAt?: string;



    actualMinutes?: number;



  }): Promise<Activity> {



    const description =



      this.requireText(



        input.description,



        "Activity description"



      );



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    if (



      input.actualMinutes !== undefined



    ) {



      this.validatePositiveNumber(



        input.actualMinutes,



        "Actual minutes"



      );



    }



    this.validateOptionalDate(



      input.startedAt,



      "Activity start time"



    );



    this.validateOptionalDate(



      input.completedAt,



      "Activity completion time"



    );



    const activity: Activity = {



      id: this.id(),



      taskId: input.taskId,



      goalId: input.goalId,



      type: input.type,



      description,



      startedAt:



        input.startedAt ??



        this.now(),



      completedAt:



        input.completedAt,



      actualMinutes:



        input.actualMinutes,



      createdAt: this.now(),



    };



    return this.repository.createActivity(



      activity



    );



  }



  async listGoalActivities(



    goalId: string



  ): Promise<Activity[]> {



    await this.getGoal(goalId);



    return this.repository.listActivitiesByGoal(



      goalId



    );



  }



  async listTaskActivities(



    taskId: string



  ): Promise<Activity[]> {



    await this.getTask(taskId);



    return this.repository.listActivitiesByTask(



      taskId



    );



  }



  // ─────────────────────────────────────────────



  // Commitments



  // ─────────────────────────────────────────────



  async createCommitment(input: {



    description: string;



    type: Commitment["type"];



    goalId?: string;



    taskId?: string;



    dueAt?: string;



  }): Promise<Commitment> {



    const description =



      this.requireText(



        input.description,



        "Commitment description"



      );



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    this.validateOptionalDate(



      input.dueAt,



      "Commitment due date"



    );



    const commitment: Commitment = {



      id: this.id(),



      goalId: input.goalId,



      taskId: input.taskId,



      type: input.type,



      description,



      dueAt: input.dueAt,



      status: "active",



      createdAt: this.now(),



    };



    return this.repository.createCommitment(



      commitment



    );



  }



  async listGoalCommitments(



    goalId: string



  ): Promise<Commitment[]> {



    await this.getGoal(goalId);







    return this.repository.listCommitmentsByGoal(



      goalId



    );



  }  



async resolveCommitment(



    commitmentId: string,



    status: "kept" | "broken" | "cancelled",



    input?: {



      brokenReason?: string;



      recoveryAction?: string;



    }



  ): Promise<Commitment> {



    const commitment =



      await this.repository.getCommitment(



        commitmentId



      );



    if (!commitment) {



      throw new NotFoundError(



        `Commitment "${commitmentId}" was not found.`



      );



    }



    return this.repository.updateCommitment({



      ...commitment,



      status,



      brokenReason:



        this.cleanOptionalText(



          input?.brokenReason



        ),



      recoveryAction:



        this.cleanOptionalText(



          input?.recoveryAction



        ),



      resolvedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Ideas



  // ─────────────────────────────────────────────



  async createIdea(input: {



    name: string;



    description?: string;



    category?: string;



    notes?: string;



  }): Promise<Idea> {



    const idea: Idea = {



      id: this.id(),



      name: this.requireText(



        input.name,



        "Idea name"



      ),



      description:



        this.cleanOptionalText(



          input.description



        ),



      status: "new",



      category:



        this.cleanOptionalText(



          input.category



        ),



      notes:



        this.cleanOptionalText(



          input.notes



        ),



      createdAt: this.now(),



      updatedAt: this.now(),



    };



    return this.repository.createIdea(



      idea



    );



  }



  async listIdeas(): Promise<Idea[]> {



    return this.repository.listIdeas();



  }



  async updateIdeaStatus(



    ideaId: string,



    status: Idea["status"]



  ): Promise<Idea> {



    const idea =



      await this.repository.getIdea(



        ideaId



      );



    if (!idea) {



      throw new NotFoundError(



        `Idea "${ideaId}" was not found.`



      );



    }



    return this.repository.updateIdea({



      ...idea,



      status,



      updatedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Inbox / Quick Capture



  // ─────────────────────────────────────────────



  async captureInboxItem(input: {



    type: InboxItem["type"];



    title: string;



    content?: string;



    source?: string;



  }): Promise<InboxItem> {



    const item: InboxItem = {



      id: this.id(),



      type: input.type,



      title: this.requireText(



        input.title,



        "Inbox title"



      ),



      content:



        this.cleanOptionalText(



          input.content



        ),



      status: "unprocessed",



      source:



        this.cleanOptionalText(



          input.source



        ),



      createdAt: this.now(),



    };



    return this.repository.createInboxItem(



      item



    );



  }



  async listInboxItems(): Promise<



    InboxItem[]



  > {



    return this.repository.listInboxItems();



  }



  async markInboxItemProcessed(



    itemId: string



  ): Promise<InboxItem> {



    const item =



      await this.repository.getInboxItem(



        itemId



      );



    if (!item) {



      throw new NotFoundError(



        `Inbox item "${itemId}" was not found.`



      );



    }



    return this.repository.updateInboxItem({



      ...item,



      status: "processed",



      processedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Research / R&D



  // ─────────────────────────────────────────────



  async createResearchProject(input: {



    title: string;



    description?: string;



    goalId?: string;



    taskId?: string;



    ideaId?: string;



    problemId?: string;



    decisionId?: string;



  }): Promise<ResearchProject> {



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    const research: ResearchProject = {



      id: this.id(),



      title: this.requireText(



        input.title,



        "Research title"



      ),



      description:



        this.cleanOptionalText(



          input.description



        ),



      status: "active",



      goalId: input.goalId,



      taskId: input.taskId,



      ideaId: input.ideaId,



      problemId: input.problemId,



      decisionId: input.decisionId,



      createdAt: this.now(),



      updatedAt: this.now(),



    };



    return this.repository.createResearchProject(



      research



    );



  }



  async addResearchFinding(input: {



    researchId: string;



    title: string;



    content: string;



    evidenceType: ResearchFinding["evidenceType"];



    confidence?: number;



    sourceIds?: string[];



  }): Promise<ResearchFinding> {



    const research =



      await this.repository.getResearchProject(



        input.researchId



      );



    if (!research) {



      throw new NotFoundError(



        `Research project "${input.researchId}" was not found.`



      );



    }



    if (



      input.confidence !== undefined &&



      (!Number.isFinite(



        input.confidence



      ) ||



        input.confidence < 0 ||



        input.confidence > 1)



    ) {



      throw new ValidationError(



        "Research confidence must be between 0 and 1."



      );



    }



    const finding: ResearchFinding = {



      id: this.id(),



      researchId:



        input.researchId,



      title: this.requireText(



        input.title,



        "Finding title"



      ),



      content: this.requireText(



        input.content,



        "Finding content"



      ),



      evidenceType:



        input.evidenceType,



      confidence:



        input.confidence,



      sourceIds:



        input.sourceIds,



      createdAt: this.now(),



    };



    return this.repository.createResearchFinding(



      finding



    );



  }



  async addResearchSource(input: {



    researchId: string;



    title: string;



    url?: string;



    publisher?: string;



    reliability?: number;



    relevance?: number;



    independence?: number;



    potentialBias?: string;



    notes?: string;



  }): Promise<ResearchSource> {



    const research =



      await this.repository.getResearchProject(



        input.researchId



      );



    if (!research) {



      throw new NotFoundError(



        `Research project "${input.researchId}" was not found.`



      );



    }



    const source: ResearchSource = {



      id: this.id(),



      researchId:



        input.researchId,



      title: this.requireText(



        input.title,



        "Source title"



      ),



      url:



        this.cleanOptionalText(



          input.url



        ),



      publisher:



        this.cleanOptionalText(



          input.publisher



        ),



      accessedAt: this.now(),



      reliability:



        input.reliability,



      relevance:



        input.relevance,



      independence:



        input.independence,



      potentialBias:



        this.cleanOptionalText(



          input.potentialBias



        ),



      notes:



        this.cleanOptionalText(



          input.notes



        ),



      createdAt: this.now(),



    };



    return this.repository.createResearchSource(



      source



    );



  }



  async completeResearchProject(



    researchId: string,



    input?: {



      conclusion?: string;



      uncertainty?: string;



    }



  ): Promise<ResearchProject> {



    const research =



      await this.repository.getResearchProject(



        researchId



      );



    if (!research) {



      throw new NotFoundError(



        `Research project "${researchId}" was not found.`



      );



    }



    const now = this.now();



    return this.repository.updateResearchProject({



      ...research,



      status: "completed",



      conclusion:



        this.cleanOptionalText(



          input?.conclusion



        ),



      uncertainty:



        this.cleanOptionalText(



          input?.uncertainty



        ),



      updatedAt: now,



      completedAt: now,



    });



  }



  // ─────────────────────────────────────────────



  // Decisions



  // ─────────────────────────────────────────────



  async createDecision(input: {



    title: string;



    description: string;



    goalId?: string;



    taskId?: string;



    researchId?: string;



    options?: string[];



    selectedOption?: string;



    reasoning?: string;



    expectedOutcome?: string;



    uncertainty?: string;



  }): Promise<Decision> {



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    const now = this.now();



    const decision: Decision = {



      id: this.id(),



      title: this.requireText(



        input.title,



        "Decision title"



      ),



      description:



        this.requireText(



          input.description,



          "Decision description"



        ),



      status:



        input.selectedOption



          ? "active"



          : "proposed",



      goalId: input.goalId,



      taskId: input.taskId,



      researchId:



        input.researchId,



      options: input.options,



      selectedOption:



        this.cleanOptionalText(



          input.selectedOption



        ),



      reasoning:



        this.cleanOptionalText(



          input.reasoning



        ),



      expectedOutcome:



        this.cleanOptionalText(



          input.expectedOutcome



        ),



      uncertainty:



        this.cleanOptionalText(



          input.uncertainty



        ),



      createdAt: now,



      decidedAt:



        input.selectedOption



          ? now



          : undefined,



    };



    return this.repository.createDecision(



      decision



    );



  }



  async recordDecisionOutcome(



    decisionId: string,



    actualOutcome: string



  ): Promise<Decision> {



    const decision =



      await this.repository.getDecision(



        decisionId



      );



    if (!decision) {



      throw new NotFoundError(



        `Decision "${decisionId}" was not found.`



      );



    }



    return this.repository.updateDecision({



      ...decision,



      status: "completed",



      actualOutcome:



        this.requireText(



          actualOutcome,



          "Actual outcome"



        ),



      resolvedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // AI Memory



  // ─────────────────────────────────────────────



  async createMemory(input: {
  scope: AIMemory["scope"];
  goalId?: string;
  title: string;
  content: string;
  strength: AIMemory["strength"];
  confidence?: number;
  evidenceCount?: number;
  sourcePatternIds?: string[];
  neverLearn?: boolean;
}): Promise<AIMemory> {
  if (input.goalId) {
    await this.getGoal(input.goalId);
  }

  if (
    input.scope === "goal" &&
    !input.goalId
  ) {
    throw new ValidationError(
      "Goal-scoped memory requires a goal ID."
    );
  }

  if (
    input.scope !== "goal" &&
    input.goalId
  ) {
    throw new ValidationError(
      "Only goal-scoped memory may contain a goal ID."
    );
  }

  if (
    input.confidence !== undefined &&
    (
      !Number.isFinite(input.confidence) ||
      input.confidence < 0 ||
      input.confidence > 1
    )
  ) {
    throw new ValidationError(
      "Memory confidence must be between 0 and 1."
    );
  }

  if (
    input.evidenceCount !== undefined &&
    (
      !Number.isInteger(
        input.evidenceCount
      ) ||
      input.evidenceCount < 0
    )
  ) {
    throw new ValidationError(
      "Memory evidence count must be a non-negative integer."
    );
  }

  const now = this.now();

  const memory: AIMemory = {
    id: this.id(),

    scope: input.scope,

    goalId:
      input.scope === "goal"
        ? input.goalId
        : undefined,

    title: this.requireText(
      input.title,
      "Memory title"
    ),

    content: this.requireText(
      input.content,
      "Memory content"
    ),

    strength: input.strength,

    confidence: input.confidence,

    evidenceCount:
      input.evidenceCount,

    sourcePatternIds:
      input.sourcePatternIds,

    neverLearn:
      input.neverLearn,

    createdAt: now,

    updatedAt: now,

    lastConfirmedAt: now,
  };

  return this.repository.createMemory(
    memory
  );
}

async getMemory(
  memoryId: string
): Promise<AIMemory> {
  const memory =
    await this.repository.getMemory(
      memoryId
    );

  if (!memory) {
    throw new NotFoundError(
      "AI memory not found."
    );
  }

  return memory;
}

async updateMemory(
  memoryId: string,
  input: {
    title?: string;
    content?: string;
    strength?: AIMemory["strength"];
    confidence?: number;
    evidenceCount?: number;
    sourcePatternIds?: string[];
    neverLearn?: boolean;
    lastConfirmedAt?: string;
    decayedAt?: string | null;
  }
): Promise<AIMemory> {
  const existing =
    await this.getMemory(memoryId);

  if (
    input.confidence !== undefined &&
    (
      !Number.isFinite(input.confidence) ||
      input.confidence < 0 ||
      input.confidence > 1
    )
  ) {
    throw new ValidationError(
      "Memory confidence must be between 0 and 1."
    );
  }

  if (
    input.evidenceCount !== undefined &&
    (
      !Number.isInteger(
        input.evidenceCount
      ) ||
      input.evidenceCount < 0
    )
  ) {
    throw new ValidationError(
      "Memory evidence count must be a non-negative integer."
    );
  }

  if (
    input.lastConfirmedAt !== undefined
  ) {
    this.validateOptionalDate(
      input.lastConfirmedAt,
      "Memory last confirmed date"
    );
  }

  if (
    input.decayedAt !== undefined &&
    input.decayedAt !== null
  ) {
    this.validateOptionalDate(
      input.decayedAt,
      "Memory decay date"
    );
  }

  const updated: AIMemory = {
    ...existing,

    title:
      input.title !== undefined
        ? this.requireText(
            input.title,
            "Memory title"
          )
        : existing.title,

    content:
      input.content !== undefined
        ? this.requireText(
            input.content,
            "Memory content"
          )
        : existing.content,

    strength:
      input.strength ??
      existing.strength,

    confidence:
      input.confidence ??
      existing.confidence,

    evidenceCount:
      input.evidenceCount ??
      existing.evidenceCount,

    sourcePatternIds:
      input.sourcePatternIds ??
      existing.sourcePatternIds,

    neverLearn:
      input.neverLearn ??
      existing.neverLearn,

    lastConfirmedAt:
      input.lastConfirmedAt ??
      existing.lastConfirmedAt,

    decayedAt:
      input.decayedAt === null
        ? undefined
        : (
            input.decayedAt ??
            existing.decayedAt
          ),

    updatedAt: this.now(),
  };

  return this.repository.updateMemory(
    updated
  );
}

async listMemories(): Promise<
  AIMemory[]
> {
  return this.repository.listMemories();
}

async listGoalMemories(
  goalId: string
): Promise<AIMemory[]> {
  await this.getGoal(goalId);

  return this.repository.listMemoriesByGoal(
    goalId
  );
}


  // ─────────────────────────────────────────────



  // Pattern Lab



  // ─────────────────────────────────────────────



  async createPattern(input: {



    title: string;



    description: string;



    polarity: Pattern["polarity"];



    evidenceLevel: Pattern["evidenceLevel"];



    confidence?: number;



    evidenceCount?: number;



    domains?: string[];



    relatedGoalIds?: string[];



    relatedTaskIds?: string[];



    countermeasures?: string[];



    earlyWarningSignals?: string[];



  }): Promise<Pattern> {



    const pattern: Pattern = {



      id: this.id(),



      title: this.requireText(



        input.title,



        "Pattern title"



      ),



      description:



        this.requireText(



          input.description,



          "Pattern description"



        ),



      status: "hypothesis",



      polarity:



        input.polarity,



      evidenceLevel:



        input.evidenceLevel,



      confidence:



        input.confidence,



      evidenceCount:



        input.evidenceCount,



      domains: input.domains,



      relatedGoalIds:



        input.relatedGoalIds,



      relatedTaskIds:



        input.relatedTaskIds,



      countermeasures:



        input.countermeasures,



      earlyWarningSignals:



        input.earlyWarningSignals,



      createdAt: this.now(),



      updatedAt: this.now(),



      lastObservedAt: this.now(),



    };



    return this.repository.createPattern(



      pattern



    );



  }



  async listPatterns(): Promise<



    Pattern[]



  > {



    return this.repository.listPatterns();



  }



  async createExperiment(input: {



    title: string;



    hypothesis: string;



    conditions?: string[];



    expectedOutcome?: string;



    relatedPatternId?: string;



    goalId?: string;



  }): Promise<Experiment> {



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    const experiment: Experiment = {



      id: this.id(),



      title: this.requireText(



        input.title,



        "Experiment title"



      ),



      hypothesis:



        this.requireText(



          input.hypothesis,



          "Experiment hypothesis"



        ),



      conditions:



        input.conditions,



      expectedOutcome:



        this.cleanOptionalText(



          input.expectedOutcome



        ),



      status: "proposed",



      relatedPatternId:



        input.relatedPatternId,



      goalId: input.goalId,



      createdAt: this.now(),



    };



    return this.repository.createExperiment(



      experiment



    );



  }



  // ─────────────────────────────────────────────



  // Approvals



  // ─────────────────────────────────────────────



  async createApproval(input: {



    type: ApprovalRequest["type"];



    title: string;



    description: string;



    proposedChange: string;



    affectedObjects?: string[];



    impact?: string;



    reversible?: boolean;



  }): Promise<ApprovalRequest> {



    const approval: ApprovalRequest = {



      id: this.id(),



      type: input.type,



      title: this.requireText(



        input.title,



        "Approval title"



      ),



      description:



        this.requireText(



          input.description,



          "Approval description"



        ),



      proposedChange:



        this.requireText(



          input.proposedChange,



          "Proposed change"



        ),



      affectedObjects:



        input.affectedObjects,



      impact:



        this.cleanOptionalText(



          input.impact



        ),



      reversible:



        input.reversible,



      status: "pending",
      expiresAt: new Date(Date.now() + 15 * 60000).toISOString(),



      createdAt: this.now(),



    };



    return this.repository.createApproval(



      approval



    );



  }



  async decideApproval(



    approvalId: string,



    status: Extract<



      ApprovalStatus,



      "approved" | "rejected"



    >,



    reason?: string



  ): Promise<ApprovalRequest> {



    const approval =



      await this.repository.getApproval(



        approvalId



      );



    if (!approval) {



      throw new NotFoundError(



        `Approval "${approvalId}" was not found.`



      );



    }



    if (



      approval.status !== "pending"



    ) {



      throw new ConflictError(



        "Approval has already been resolved."



      );



    }



    return this.repository.updateApproval({



      ...approval,



      status,



      decidedAt: this.now(),



      decisionReason:



        this.cleanOptionalText(reason),



    });



  }



  async listPendingApprovals(): Promise<



    ApprovalRequest[]



  > {



    const approvals =



      await this.repository.listApprovals();



    return approvals.filter(



      (approval) =>



        approval.status === "pending"



    );



  }



  // ─────────────────────────────────────────────



  // Overrides / Lifelines



  // ─────────────────────────────────────────────



  async createOverride(input: {



    type: Override["type"];



    name: string;



    remainingUses?: number;



  }): Promise<Override> {



    if (



      input.remainingUses !== undefined &&



      (!Number.isInteger(



        input.remainingUses



      ) ||



        input.remainingUses < 0)



    ) {



      throw new ValidationError(



        "Remaining override uses must be a non-negative integer."



      );



    }



    const override: Override = {



      id: this.id(),



      type: input.type,



      name: this.requireText(



        input.name,



        "Override name"



      ),



      status: "available",



      remainingUses:



        input.remainingUses,



      createdAt: this.now(),



    };



    return this.repository.createOverride(



      override



    );



  }



  async useOverride(



    overrideId: string,



    reason: string



  ): Promise<Override> {



    const override =



      await this.repository.getOverride(



        overrideId



      );



    if (!override) {



      throw new NotFoundError(



        `Override "${overrideId}" was not found.`



      );



    }



    if (override.status === "locked") {



      throw new ValidationError(



        "This override is currently locked."



      );



    }



    if (



      override.remainingUses !==



        undefined &&



      override.remainingUses <= 0



    ) {



      throw new ValidationError(



        "This override has no remaining uses."



      );



    }



    const remainingUses =



      override.remainingUses !==



      undefined



        ? Math.max(



            0,



            override.remainingUses - 1



          )



        : undefined;



    return this.repository.updateOverride({



      ...override,



      status:



        remainingUses === 0



          ? "locked"



          : "used",



      remainingUses,



      reason: this.requireText(



        reason,



        "Override reason"



      ),



      usedAt: this.now(),



    });



  }



  // ─────────────────────────────────────────────



  // Notifications



  // ─────────────────────────────────────────────



  async createNotification(input: {



    title: string;



    message: string;



    channel?: Notification["channel"];



    priority?: Notification["priority"];



    scheduledAt?: string;



    goalId?: string;



    taskId?: string;



  }): Promise<Notification> {



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    this.validateOptionalDate(



      input.scheduledAt,



      "Notification schedule"



    );



    const notification: Notification = {



      id: this.id(),



      title: this.requireText(



        input.title,



        "Notification title"



      ),



      message: this.requireText(



        input.message,



        "Notification message"



      ),



      channel:



        input.channel ??



        "in_app",



      priority:



        input.priority ??



        "normal",



      status: "scheduled",



      scheduledAt:



        input.scheduledAt,



      goalId: input.goalId,



      taskId: input.taskId,



      createdAt: this.now(),



    };



    return this.repository.createNotification(



      notification



    );



  }



  async listNotifications(): Promise<



    Notification[]



  > {



    return this.repository.listNotifications();



  }



  // ─────────────────────────────────────────────



  // Interventions



  // ─────────────────────────────────────────────



  async createIntervention(input: {



    type: Intervention["type"];



    title: string;



    message: string;



    reason?: string;



    goalId?: string;



    taskId?: string;



    pressure?: number;



  }): Promise<Intervention> {



    if (input.goalId) {



      await this.getGoal(input.goalId);



    }



    if (input.taskId) {



      await this.getTask(input.taskId);



    }



    const intervention: Intervention = {



      id: this.id(),



      type: input.type,



      title: this.requireText(



        input.title,



        "Intervention title"



      ),



      message: this.requireText(



        input.message,



        "Intervention message"



      ),



      reason:



        this.cleanOptionalText(



          input.reason



        ),



      goalId: input.goalId,



      taskId: input.taskId,



      pressure:



        input.pressure,



      createdAt: this.now(),



    };



    return this.repository.createIntervention(



      intervention



    );



  }



  // ─────────────────────────────────────────────

  // Security

  // ─────────────────────────────────────────────



  async recordSecurityEvent(input: {

    type: SecurityEvent["type"];

    actor?: string;

    affectedObject?: string;

    authorization?: string;

    result: SecurityEvent["result"];

    context?: string;

  }): Promise<SecurityEvent> {

    const event: SecurityEvent = {

      id: this.id(),

      type: input.type,

      actor: this.cleanOptionalText(input.actor),

      affectedObject: this.cleanOptionalText(input.affectedObject),

      authorization: this.cleanOptionalText(input.authorization),

      result: input.result,

      context: this.cleanOptionalText(input.context),

      createdAt: this.now(),

    };

    return this.repository.createSecurityEvent(event);

  }



  async listSecurityEvents(): Promise<SecurityEvent[]> {

    return this.repository.listSecurityEvents();

  }



  async recordAuditEvent(input: {

    type: AuditEvent["type"];

    actor?: string;

    objectType?: string;

    objectId?: string;

    authorization?: string;

    result?: string;

    metadata?: Record<string, unknown>;

  }): Promise<AuditEvent> {

    const event: AuditEvent = {

      id: this.id(),

      type: input.type,

      actor: this.cleanOptionalText(input.actor),

      objectType: this.cleanOptionalText(input.objectType),

      objectId: this.cleanOptionalText(input.objectId),

      authorization: this.cleanOptionalText(input.authorization),

      result: this.cleanOptionalText(input.result),

      metadata: input.metadata,

      createdAt: this.now(),

    };

    return this.repository.createAuditEvent(event);

  }



  async listAuditEvents(): Promise<AuditEvent[]> {

    return this.repository.listAuditEvents();

  }



  // ─────────────────────────────────────────────

  // Recovery

  // ─────────────────────────────────────────────



  async createRecoveryRecord(input: {

    source?: string;

    checkpoint?: string;

    affectedObjects?: string[];

    reason?: string;

  }): Promise<RecoveryRecord> {

    const record: RecoveryRecord = {

      id: this.id(),

      status: "available",

      source: this.cleanOptionalText(input.source),

      checkpoint: this.cleanOptionalText(input.checkpoint),

      affectedObjects: input.affectedObjects,

      reason: this.cleanOptionalText(input.reason),

      createdAt: this.now(),

    };

    return this.repository.createRecoveryRecord(record);

  }



  async listRecoveryRecords(): Promise<RecoveryRecord[]> {

    return this.repository.listRecoveryRecords();

  }



  async updateRecoveryRecord(

    recoveryId: string,

    input: {

      status?: RecoveryRecord["status"];

      recoveredObjects?: string[];

      corruptedObjects?: string[];

      destroyedObjects?: string[];

      reason?: string;

    }

  ): Promise<RecoveryRecord> {

    const record = await this.repository.getRecoveryRecord(recoveryId);

    if (!record) {

throw new NotFoundError(

  "Recovery record was not found."

);    }



    const validStatuses: RecoveryRecord["status"][] = [

      "available",

      "in_progress",

      "completed",

      "failed",

      "cancelled",

    ];



    if (input.status !== undefined && !validStatuses.includes(input.status)) {

      throw new ValidationError("Invalid recovery status.");

    }



    const nextStatus = input.status ?? record.status;

    const updated: RecoveryRecord = {

      ...record,

      status: nextStatus,

      recoveredObjects: input.recoveredObjects ?? record.recoveredObjects,

      corruptedObjects: input.corruptedObjects ?? record.corruptedObjects,

      destroyedObjects: input.destroyedObjects ?? record.destroyedObjects,

      reason:

        input.reason !== undefined

          ? this.cleanOptionalText(input.reason)

          : record.reason,

      completedAt:

        nextStatus === "completed" ||

        nextStatus === "failed" ||

        nextStatus === "cancelled"

          ? record.completedAt ?? this.now()

          : undefined,

    };



    return this.repository.updateRecoveryRecord(updated);

  }



  // ─────────────────────────────────────────────

  // Settings

  // ─────────────────────────────────────────────



  async getSetting(key: string): Promise<SystemSetting | null> {

    const cleanKey = this.requireText(key, "Setting key");

    return this.repository.getSetting(cleanKey);

  }



  async setSetting(key: string, value: string): Promise<SystemSetting> {

    const cleanKey = this.requireText(key, "Setting key");

    if (typeof value !== "string") {

      throw new ValidationError("Setting value must be a string.");

    }



    const existing = await this.repository.getSetting(cleanKey);

    const setting: SystemSetting = {

      id: existing?.id ?? this.id(),

      key: cleanKey,

      value,

      updatedAt: this.now(),

    };



    return this.repository.setSetting(setting);

  }



  async listSettings(): Promise<SystemSetting[]> {

    return this.repository.listSettings();

  }

}
