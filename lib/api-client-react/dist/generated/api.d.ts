import type { QueryKey, UseMutationOptions, UseMutationResult, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import type { ActualSalesInput, Approval, ApprovalDecision, AuditEntry, AuthResponse, BOMItem, Budget, BudgetUpdate, BulkPOResult, CompleteProductionInput, CsvUploadBody, CsvUploadResult, Employee, ExplanationRequest, ExplanationResponse, FeedbackResult, FinanceSummary, FinishedGood, Forecast, ForecastModel, GenerateProductionPlanInput, HRSummary, HealthStatus, InventoryGap, InventoryMovement, InventorySummary, LaunchWorkflowsInput, LaunchWorkflowsResult, LoginInput, Material, MaterialReceiptInput, MaterialRequirement, ModuleStatus, Notification, OrchestratorSummary, POApprovalInput, PendingApprovalItem, ProcurementRequest, ProductSalesData, ProductWorkflowBase, ProductWorkflowDetail, ProductWorkflowEventItem, ProductWorkflowSummary, ProductionPlan, ProductionSummary, PurchaseOrder, PurchaseOrderInput, RetrainResult, SalesDataPoint, SalesSummary, StockProjectionItem, SufficiencyResult, Supplier, SupplierSummary, Transaction, User, WorkflowApproveInput, WorkflowEvent, WorkflowEventInput, WorkflowRejectInput, WorkflowResumeInput, WorkflowState, WorkflowStateUpdate, WorkforceAllocation } from './api.schemas';
import { customFetch } from '../custom-fetch';
import type { ErrorType, BodyType } from '../custom-fetch';
type AwaitedInput<T> = PromiseLike<T> | T;
type Awaited<O> = O extends AwaitedInput<infer T> ? T : never;
type SecondParameter<T extends (...args: never) => unknown> = Parameters<T>[1];
export declare const getHealthCheckUrl: () => string;
/**
 * @summary Health check
 */
export declare const healthCheck: (options?: RequestInit) => Promise<HealthStatus>;
export declare const getHealthCheckQueryKey: () => readonly ["/api/healthz"];
export declare const getHealthCheckQueryOptions: <TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData> & {
    queryKey: QueryKey;
};
export type HealthCheckQueryResult = NonNullable<Awaited<ReturnType<typeof healthCheck>>>;
export type HealthCheckQueryError = ErrorType<unknown>;
/**
 * @summary Health check
 */
export declare function useHealthCheck<TData = Awaited<ReturnType<typeof healthCheck>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof healthCheck>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getLoginUrl: () => string;
/**
 * @summary Login user
 */
export declare const login: (loginInput: LoginInput, options?: RequestInit) => Promise<AuthResponse>;
export declare const getLoginMutationOptions: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export type LoginMutationResult = NonNullable<Awaited<ReturnType<typeof login>>>;
export type LoginMutationBody = BodyType<LoginInput>;
export type LoginMutationError = ErrorType<void>;
/**
* @summary Login user
*/
export declare const useLogin: <TError = ErrorType<void>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof login>>, TError, {
        data: BodyType<LoginInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof login>>, TError, {
    data: BodyType<LoginInput>;
}, TContext>;
export declare const getLogoutUrl: () => string;
/**
 * @summary Logout user
 */
export declare const logout: (options?: RequestInit) => Promise<void>;
export declare const getLogoutMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
export type LogoutMutationResult = NonNullable<Awaited<ReturnType<typeof logout>>>;
export type LogoutMutationError = ErrorType<unknown>;
/**
* @summary Logout user
*/
export declare const useLogout: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof logout>>, TError, void, TContext>;
export declare const getGetMeUrl: () => string;
/**
 * @summary Get current user
 */
export declare const getMe: (options?: RequestInit) => Promise<User>;
export declare const getGetMeQueryKey: () => readonly ["/api/auth/me"];
export declare const getGetMeQueryOptions: <TData = Awaited<ReturnType<typeof getMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMeQueryResult = NonNullable<Awaited<ReturnType<typeof getMe>>>;
export type GetMeQueryError = ErrorType<void>;
/**
 * @summary Get current user
 */
export declare function useGetMe<TData = Awaited<ReturnType<typeof getMe>>, TError = ErrorType<void>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMe>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getConnectSSEUrl: () => string;
/**
 * @summary Connect to Server-Sent Events stream
 */
export declare const connectSSE: (options?: RequestInit) => Promise<void>;
export declare const getConnectSSEQueryKey: () => readonly ["/api/sse"];
export declare const getConnectSSEQueryOptions: <TData = Awaited<ReturnType<typeof connectSSE>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof connectSSE>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof connectSSE>>, TError, TData> & {
    queryKey: QueryKey;
};
export type ConnectSSEQueryResult = NonNullable<Awaited<ReturnType<typeof connectSSE>>>;
export type ConnectSSEQueryError = ErrorType<unknown>;
/**
 * @summary Connect to Server-Sent Events stream
 */
export declare function useConnectSSE<TData = Awaited<ReturnType<typeof connectSSE>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof connectSSE>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUploadSalesCSVUrl: () => string;
/**
 * @summary Upload CSV with product sales data
 */
export declare const uploadSalesCSV: (uploadSalesCSVBody: string | CsvUploadBody, options?: RequestInit) => Promise<CsvUploadResult>;
export declare const getUploadSalesCSVMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadSalesCSV>>, TError, {
        data: BodyType<string | CsvUploadBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof uploadSalesCSV>>, TError, {
    data: BodyType<string | CsvUploadBody>;
}, TContext>;
export type UploadSalesCSVMutationResult = NonNullable<Awaited<ReturnType<typeof uploadSalesCSV>>>;
export type UploadSalesCSVMutationBody = BodyType<string | CsvUploadBody>;
export type UploadSalesCSVMutationError = ErrorType<unknown>;
/**
* @summary Upload CSV with product sales data
*/
export declare const useUploadSalesCSV: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof uploadSalesCSV>>, TError, {
        data: BodyType<string | CsvUploadBody>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof uploadSalesCSV>>, TError, {
    data: BodyType<string | CsvUploadBody>;
}, TContext>;
export declare const getGetProductsUrl: () => string;
/**
 * @summary Get all product sales data
 */
export declare const getProducts: (options?: RequestInit) => Promise<ProductSalesData[]>;
export declare const getGetProductsQueryKey: () => readonly ["/api/sales/products"];
export declare const getGetProductsQueryOptions: <TData = Awaited<ReturnType<typeof getProducts>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProducts>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductsQueryResult = NonNullable<Awaited<ReturnType<typeof getProducts>>>;
export type GetProductsQueryError = ErrorType<unknown>;
/**
 * @summary Get all product sales data
 */
export declare function useGetProducts<TData = Awaited<ReturnType<typeof getProducts>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProducts>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getLaunchProductWorkflowsUrl: () => string;
/**
 * @summary Launch parallel workflow pipelines for all forecasted products
 */
export declare const launchProductWorkflows: (launchWorkflowsInput?: LaunchWorkflowsInput, options?: RequestInit) => Promise<LaunchWorkflowsResult>;
export declare const getLaunchProductWorkflowsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof launchProductWorkflows>>, TError, {
        data?: BodyType<LaunchWorkflowsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof launchProductWorkflows>>, TError, {
    data?: BodyType<LaunchWorkflowsInput>;
}, TContext>;
export type LaunchProductWorkflowsMutationResult = NonNullable<Awaited<ReturnType<typeof launchProductWorkflows>>>;
export type LaunchProductWorkflowsMutationBody = BodyType<LaunchWorkflowsInput> | undefined;
export type LaunchProductWorkflowsMutationError = ErrorType<unknown>;
/**
* @summary Launch parallel workflow pipelines for all forecasted products
*/
export declare const useLaunchProductWorkflows: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof launchProductWorkflows>>, TError, {
        data?: BodyType<LaunchWorkflowsInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof launchProductWorkflows>>, TError, {
    data?: BodyType<LaunchWorkflowsInput>;
}, TContext>;
export declare const getGetWorkflowAuditTrailUrl: () => string;
/**
 * @summary Get full admin decision audit trail across all workflows
 */
export declare const getWorkflowAuditTrail: (options?: RequestInit) => Promise<AuditEntry[]>;
export declare const getGetWorkflowAuditTrailQueryKey: () => readonly ["/api/workflows/audit"];
export declare const getGetWorkflowAuditTrailQueryOptions: <TData = Awaited<ReturnType<typeof getWorkflowAuditTrail>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowAuditTrail>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkflowAuditTrail>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkflowAuditTrailQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkflowAuditTrail>>>;
export type GetWorkflowAuditTrailQueryError = ErrorType<unknown>;
/**
 * @summary Get full admin decision audit trail across all workflows
 */
export declare function useGetWorkflowAuditTrail<TData = Awaited<ReturnType<typeof getWorkflowAuditTrail>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowAuditTrail>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetProductWorkflowsUrl: () => string;
/**
 * @summary Get all product workflow pipelines
 */
export declare const getProductWorkflows: (options?: RequestInit) => Promise<ProductWorkflowSummary[]>;
export declare const getGetProductWorkflowsQueryKey: () => readonly ["/api/workflows"];
export declare const getGetProductWorkflowsQueryOptions: <TData = Awaited<ReturnType<typeof getProductWorkflows>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflows>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflows>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductWorkflowsQueryResult = NonNullable<Awaited<ReturnType<typeof getProductWorkflows>>>;
export type GetProductWorkflowsQueryError = ErrorType<unknown>;
/**
 * @summary Get all product workflow pipelines
 */
export declare function useGetProductWorkflows<TData = Awaited<ReturnType<typeof getProductWorkflows>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflows>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPendingWorkflowApprovalsUrl: () => string;
/**
 * @summary Get all pending approvals across workflows
 */
export declare const getPendingWorkflowApprovals: (options?: RequestInit) => Promise<PendingApprovalItem[]>;
export declare const getGetPendingWorkflowApprovalsQueryKey: () => readonly ["/api/workflows/approvals/pending"];
export declare const getGetPendingWorkflowApprovalsQueryOptions: <TData = Awaited<ReturnType<typeof getPendingWorkflowApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPendingWorkflowApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPendingWorkflowApprovals>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPendingWorkflowApprovalsQueryResult = NonNullable<Awaited<ReturnType<typeof getPendingWorkflowApprovals>>>;
export type GetPendingWorkflowApprovalsQueryError = ErrorType<unknown>;
/**
 * @summary Get all pending approvals across workflows
 */
export declare function useGetPendingWorkflowApprovals<TData = Awaited<ReturnType<typeof getPendingWorkflowApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPendingWorkflowApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetProductWorkflowUrl: (id: number) => string;
/**
 * @summary Get a single workflow with events and approvals
 */
export declare const getProductWorkflow: (id: number, options?: RequestInit) => Promise<ProductWorkflowDetail>;
export declare const getGetProductWorkflowQueryKey: (id: number) => readonly [`/api/workflows/${number}`];
export declare const getGetProductWorkflowQueryOptions: <TData = Awaited<ReturnType<typeof getProductWorkflow>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflow>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflow>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductWorkflowQueryResult = NonNullable<Awaited<ReturnType<typeof getProductWorkflow>>>;
export type GetProductWorkflowQueryError = ErrorType<unknown>;
/**
 * @summary Get a single workflow with events and approvals
 */
export declare function useGetProductWorkflow<TData = Awaited<ReturnType<typeof getProductWorkflow>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductWorkflow>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getApproveWorkflowStageUrl: (id: number) => string;
/**
 * @summary Approve a workflow stage
 */
export declare const approveWorkflowStage: (id: number, workflowApproveInput: WorkflowApproveInput, options?: RequestInit) => Promise<ProductWorkflowBase>;
export declare const getApproveWorkflowStageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowStage>>, TError, {
        id: number;
        data: BodyType<WorkflowApproveInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowStage>>, TError, {
    id: number;
    data: BodyType<WorkflowApproveInput>;
}, TContext>;
export type ApproveWorkflowStageMutationResult = NonNullable<Awaited<ReturnType<typeof approveWorkflowStage>>>;
export type ApproveWorkflowStageMutationBody = BodyType<WorkflowApproveInput>;
export type ApproveWorkflowStageMutationError = ErrorType<unknown>;
/**
* @summary Approve a workflow stage
*/
export declare const useApproveWorkflowStage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approveWorkflowStage>>, TError, {
        id: number;
        data: BodyType<WorkflowApproveInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof approveWorkflowStage>>, TError, {
    id: number;
    data: BodyType<WorkflowApproveInput>;
}, TContext>;
export declare const getRejectWorkflowStageUrl: (id: number) => string;
/**
 * @summary Reject a workflow stage with reason
 */
export declare const rejectWorkflowStage: (id: number, workflowRejectInput: WorkflowRejectInput, options?: RequestInit) => Promise<ProductWorkflowBase>;
export declare const getRejectWorkflowStageMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rejectWorkflowStage>>, TError, {
        id: number;
        data: BodyType<WorkflowRejectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof rejectWorkflowStage>>, TError, {
    id: number;
    data: BodyType<WorkflowRejectInput>;
}, TContext>;
export type RejectWorkflowStageMutationResult = NonNullable<Awaited<ReturnType<typeof rejectWorkflowStage>>>;
export type RejectWorkflowStageMutationBody = BodyType<WorkflowRejectInput>;
export type RejectWorkflowStageMutationError = ErrorType<unknown>;
/**
* @summary Reject a workflow stage with reason
*/
export declare const useRejectWorkflowStage: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof rejectWorkflowStage>>, TError, {
        id: number;
        data: BodyType<WorkflowRejectInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof rejectWorkflowStage>>, TError, {
    id: number;
    data: BodyType<WorkflowRejectInput>;
}, TContext>;
export declare const getResumeWorkflowUrl: (id: number) => string;
/**
 * @summary Resume a paused/held workflow
 */
export declare const resumeWorkflow: (id: number, workflowResumeInput: WorkflowResumeInput, options?: RequestInit) => Promise<ProductWorkflowBase>;
export declare const getResumeWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resumeWorkflow>>, TError, {
        id: number;
        data: BodyType<WorkflowResumeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resumeWorkflow>>, TError, {
    id: number;
    data: BodyType<WorkflowResumeInput>;
}, TContext>;
export type ResumeWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof resumeWorkflow>>>;
export type ResumeWorkflowMutationBody = BodyType<WorkflowResumeInput>;
export type ResumeWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Resume a paused/held workflow
*/
export declare const useResumeWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resumeWorkflow>>, TError, {
        id: number;
        data: BodyType<WorkflowResumeInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resumeWorkflow>>, TError, {
    id: number;
    data: BodyType<WorkflowResumeInput>;
}, TContext>;
export declare const getGetWorkflowEventsUrl: (id: number) => string;
/**
 * @summary Get events for a workflow
 */
export declare const getWorkflowEvents: (id: number, options?: RequestInit) => Promise<ProductWorkflowEventItem[]>;
export declare const getGetWorkflowEventsQueryKey: (id: number) => readonly [`/api/workflows/${number}/events`];
export declare const getGetWorkflowEventsQueryOptions: <TData = Awaited<ReturnType<typeof getWorkflowEvents>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowEvents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkflowEvents>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkflowEventsQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkflowEvents>>>;
export type GetWorkflowEventsQueryError = ErrorType<unknown>;
/**
 * @summary Get events for a workflow
 */
export declare function useGetWorkflowEvents<TData = Awaited<ReturnType<typeof getWorkflowEvents>>, TError = ErrorType<unknown>>(id: number, options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowEvents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWorkflowStateUrl: () => string;
/**
 * @summary Get current workflow state
 */
export declare const getWorkflowState: (options?: RequestInit) => Promise<WorkflowState>;
export declare const getGetWorkflowStateQueryKey: () => readonly ["/api/orchestrator/state"];
export declare const getGetWorkflowStateQueryOptions: <TData = Awaited<ReturnType<typeof getWorkflowState>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowState>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkflowState>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkflowStateQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkflowState>>>;
export type GetWorkflowStateQueryError = ErrorType<unknown>;
/**
 * @summary Get current workflow state
 */
export declare function useGetWorkflowState<TData = Awaited<ReturnType<typeof getWorkflowState>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkflowState>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateWorkflowStateUrl: () => string;
/**
 * @summary Update workflow state
 */
export declare const updateWorkflowState: (workflowStateUpdate: WorkflowStateUpdate, options?: RequestInit) => Promise<WorkflowState>;
export declare const getUpdateWorkflowStateMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateWorkflowState>>, TError, {
        data: BodyType<WorkflowStateUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateWorkflowState>>, TError, {
    data: BodyType<WorkflowStateUpdate>;
}, TContext>;
export type UpdateWorkflowStateMutationResult = NonNullable<Awaited<ReturnType<typeof updateWorkflowState>>>;
export type UpdateWorkflowStateMutationBody = BodyType<WorkflowStateUpdate>;
export type UpdateWorkflowStateMutationError = ErrorType<unknown>;
/**
* @summary Update workflow state
*/
export declare const useUpdateWorkflowState: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateWorkflowState>>, TError, {
        data: BodyType<WorkflowStateUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateWorkflowState>>, TError, {
    data: BodyType<WorkflowStateUpdate>;
}, TContext>;
export declare const getGetEventsUrl: () => string;
/**
 * @summary Get event log
 */
export declare const getEvents: (options?: RequestInit) => Promise<WorkflowEvent[]>;
export declare const getGetEventsQueryKey: () => readonly ["/api/orchestrator/events"];
export declare const getGetEventsQueryOptions: <TData = Awaited<ReturnType<typeof getEvents>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getEvents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getEvents>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetEventsQueryResult = NonNullable<Awaited<ReturnType<typeof getEvents>>>;
export type GetEventsQueryError = ErrorType<unknown>;
/**
 * @summary Get event log
 */
export declare function useGetEvents<TData = Awaited<ReturnType<typeof getEvents>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getEvents>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreateEventUrl: () => string;
/**
 * @summary Create workflow event
 */
export declare const createEvent: (workflowEventInput: WorkflowEventInput, options?: RequestInit) => Promise<WorkflowEvent>;
export declare const getCreateEventMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createEvent>>, TError, {
        data: BodyType<WorkflowEventInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createEvent>>, TError, {
    data: BodyType<WorkflowEventInput>;
}, TContext>;
export type CreateEventMutationResult = NonNullable<Awaited<ReturnType<typeof createEvent>>>;
export type CreateEventMutationBody = BodyType<WorkflowEventInput>;
export type CreateEventMutationError = ErrorType<unknown>;
/**
* @summary Create workflow event
*/
export declare const useCreateEvent: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createEvent>>, TError, {
        data: BodyType<WorkflowEventInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createEvent>>, TError, {
    data: BodyType<WorkflowEventInput>;
}, TContext>;
export declare const getGetNotificationsUrl: () => string;
/**
 * @summary Get notifications
 */
export declare const getNotifications: (options?: RequestInit) => Promise<Notification[]>;
export declare const getGetNotificationsQueryKey: () => readonly ["/api/orchestrator/notifications"];
export declare const getGetNotificationsQueryOptions: <TData = Awaited<ReturnType<typeof getNotifications>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getNotifications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getNotifications>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetNotificationsQueryResult = NonNullable<Awaited<ReturnType<typeof getNotifications>>>;
export type GetNotificationsQueryError = ErrorType<unknown>;
/**
 * @summary Get notifications
 */
export declare function useGetNotifications<TData = Awaited<ReturnType<typeof getNotifications>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getNotifications>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getMarkNotificationReadUrl: (id: number) => string;
/**
 * @summary Mark notification as read
 */
export declare const markNotificationRead: (id: number, options?: RequestInit) => Promise<Notification>;
export declare const getMarkNotificationReadMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markNotificationRead>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof markNotificationRead>>, TError, {
    id: number;
}, TContext>;
export type MarkNotificationReadMutationResult = NonNullable<Awaited<ReturnType<typeof markNotificationRead>>>;
export type MarkNotificationReadMutationError = ErrorType<unknown>;
/**
* @summary Mark notification as read
*/
export declare const useMarkNotificationRead: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof markNotificationRead>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof markNotificationRead>>, TError, {
    id: number;
}, TContext>;
export declare const getGetApprovalsUrl: () => string;
/**
 * @summary Get pending approvals
 */
export declare const getApprovals: (options?: RequestInit) => Promise<Approval[]>;
export declare const getGetApprovalsQueryKey: () => readonly ["/api/orchestrator/approvals"];
export declare const getGetApprovalsQueryOptions: <TData = Awaited<ReturnType<typeof getApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getApprovals>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetApprovalsQueryResult = NonNullable<Awaited<ReturnType<typeof getApprovals>>>;
export type GetApprovalsQueryError = ErrorType<unknown>;
/**
 * @summary Get pending approvals
 */
export declare function useGetApprovals<TData = Awaited<ReturnType<typeof getApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getProcessApprovalUrl: (id: number) => string;
/**
 * @summary Approve or reject
 */
export declare const processApproval: (id: number, approvalDecision: ApprovalDecision, options?: RequestInit) => Promise<Approval>;
export declare const getProcessApprovalMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof processApproval>>, TError, {
        id: number;
        data: BodyType<ApprovalDecision>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof processApproval>>, TError, {
    id: number;
    data: BodyType<ApprovalDecision>;
}, TContext>;
export type ProcessApprovalMutationResult = NonNullable<Awaited<ReturnType<typeof processApproval>>>;
export type ProcessApprovalMutationBody = BodyType<ApprovalDecision>;
export type ProcessApprovalMutationError = ErrorType<unknown>;
/**
* @summary Approve or reject
*/
export declare const useProcessApproval: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof processApproval>>, TError, {
        id: number;
        data: BodyType<ApprovalDecision>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof processApproval>>, TError, {
    id: number;
    data: BodyType<ApprovalDecision>;
}, TContext>;
export declare const getGetModuleStatusUrl: () => string;
/**
 * @summary Get all module statuses
 */
export declare const getModuleStatus: (options?: RequestInit) => Promise<ModuleStatus[]>;
export declare const getGetModuleStatusQueryKey: () => readonly ["/api/orchestrator/module-status"];
export declare const getGetModuleStatusQueryOptions: <TData = Awaited<ReturnType<typeof getModuleStatus>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getModuleStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getModuleStatus>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetModuleStatusQueryResult = NonNullable<Awaited<ReturnType<typeof getModuleStatus>>>;
export type GetModuleStatusQueryError = ErrorType<unknown>;
/**
 * @summary Get all module statuses
 */
export declare function useGetModuleStatus<TData = Awaited<ReturnType<typeof getModuleStatus>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getModuleStatus>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getResetWorkflowUrl: () => string;
/**
 * @summary Reset workflow to initial state
 */
export declare const resetWorkflow: (options?: RequestInit) => Promise<WorkflowState>;
export declare const getResetWorkflowMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetWorkflow>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resetWorkflow>>, TError, void, TContext>;
export type ResetWorkflowMutationResult = NonNullable<Awaited<ReturnType<typeof resetWorkflow>>>;
export type ResetWorkflowMutationError = ErrorType<unknown>;
/**
* @summary Reset workflow to initial state
*/
export declare const useResetWorkflow: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetWorkflow>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resetWorkflow>>, TError, void, TContext>;
export declare const getGetOrchestratorSummaryUrl: () => string;
/**
 * @summary Get orchestrator dashboard summary
 */
export declare const getOrchestratorSummary: (options?: RequestInit) => Promise<OrchestratorSummary>;
export declare const getGetOrchestratorSummaryQueryKey: () => readonly ["/api/orchestrator/summary"];
export declare const getGetOrchestratorSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getOrchestratorSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOrchestratorSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getOrchestratorSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetOrchestratorSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getOrchestratorSummary>>>;
export type GetOrchestratorSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get orchestrator dashboard summary
 */
export declare function useGetOrchestratorSummary<TData = Awaited<ReturnType<typeof getOrchestratorSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getOrchestratorSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetForecastUrl: () => string;
/**
 * @summary Get current forecast
 */
export declare const getForecast: (options?: RequestInit) => Promise<Forecast>;
export declare const getGetForecastQueryKey: () => readonly ["/api/sales/forecast"];
export declare const getGetForecastQueryOptions: <TData = Awaited<ReturnType<typeof getForecast>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getForecast>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getForecast>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetForecastQueryResult = NonNullable<Awaited<ReturnType<typeof getForecast>>>;
export type GetForecastQueryError = ErrorType<unknown>;
/**
 * @summary Get current forecast
 */
export declare function useGetForecast<TData = Awaited<ReturnType<typeof getForecast>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getForecast>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getRunForecastUrl: () => string;
/**
 * @summary Run forecast engine
 */
export declare const runForecast: (options?: RequestInit) => Promise<Forecast>;
export declare const getRunForecastMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof runForecast>>, TError, void, TContext>;
export type RunForecastMutationResult = NonNullable<Awaited<ReturnType<typeof runForecast>>>;
export type RunForecastMutationError = ErrorType<unknown>;
/**
* @summary Run forecast engine
*/
export declare const useRunForecast: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof runForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof runForecast>>, TError, void, TContext>;
export declare const getSyncForecastUrl: () => string;
/**
 * @summary Approve and sync forecast to production
 */
export declare const syncForecast: (options?: RequestInit) => Promise<Forecast>;
export declare const getSyncForecastMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof syncForecast>>, TError, void, TContext>;
export type SyncForecastMutationResult = NonNullable<Awaited<ReturnType<typeof syncForecast>>>;
export type SyncForecastMutationError = ErrorType<unknown>;
/**
* @summary Approve and sync forecast to production
*/
export declare const useSyncForecast: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof syncForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof syncForecast>>, TError, void, TContext>;
export declare const getResetForecastUrl: () => string;
/**
 * @summary Reset forecast data
 */
export declare const resetForecast: (options?: RequestInit) => Promise<void>;
export declare const getResetForecastMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof resetForecast>>, TError, void, TContext>;
export type ResetForecastMutationResult = NonNullable<Awaited<ReturnType<typeof resetForecast>>>;
export type ResetForecastMutationError = ErrorType<unknown>;
/**
* @summary Reset forecast data
*/
export declare const useResetForecast: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof resetForecast>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof resetForecast>>, TError, void, TContext>;
export declare const getGetModelsUrl: () => string;
/**
 * @summary Get model leaderboard
 */
export declare const getModels: (options?: RequestInit) => Promise<ForecastModel[]>;
export declare const getGetModelsQueryKey: () => readonly ["/api/sales/models"];
export declare const getGetModelsQueryOptions: <TData = Awaited<ReturnType<typeof getModels>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getModels>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getModels>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetModelsQueryResult = NonNullable<Awaited<ReturnType<typeof getModels>>>;
export type GetModelsQueryError = ErrorType<unknown>;
/**
 * @summary Get model leaderboard
 */
export declare function useGetModels<TData = Awaited<ReturnType<typeof getModels>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getModels>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetSalesHistoryUrl: () => string;
/**
 * @summary Get historical sales data
 */
export declare const getSalesHistory: (options?: RequestInit) => Promise<SalesDataPoint[]>;
export declare const getGetSalesHistoryQueryKey: () => readonly ["/api/sales/history"];
export declare const getGetSalesHistoryQueryOptions: <TData = Awaited<ReturnType<typeof getSalesHistory>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSalesHistory>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getSalesHistory>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetSalesHistoryQueryResult = NonNullable<Awaited<ReturnType<typeof getSalesHistory>>>;
export type GetSalesHistoryQueryError = ErrorType<unknown>;
/**
 * @summary Get historical sales data
 */
export declare function useGetSalesHistory<TData = Awaited<ReturnType<typeof getSalesHistory>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSalesHistory>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getSubmitActualSalesUrl: () => string;
/**
 * @summary Submit actual sales for feedback loop
 */
export declare const submitActualSales: (actualSalesInput: ActualSalesInput, options?: RequestInit) => Promise<FeedbackResult>;
export declare const getSubmitActualSalesMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitActualSales>>, TError, {
        data: BodyType<ActualSalesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitActualSales>>, TError, {
    data: BodyType<ActualSalesInput>;
}, TContext>;
export type SubmitActualSalesMutationResult = NonNullable<Awaited<ReturnType<typeof submitActualSales>>>;
export type SubmitActualSalesMutationBody = BodyType<ActualSalesInput>;
export type SubmitActualSalesMutationError = ErrorType<unknown>;
/**
* @summary Submit actual sales for feedback loop
*/
export declare const useSubmitActualSales: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitActualSales>>, TError, {
        data: BodyType<ActualSalesInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitActualSales>>, TError, {
    data: BodyType<ActualSalesInput>;
}, TContext>;
export declare const getRetrainModelUrl: () => string;
/**
 * @summary Retrain model with actual data
 */
export declare const retrainModel: (options?: RequestInit) => Promise<RetrainResult>;
export declare const getRetrainModelMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof retrainModel>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof retrainModel>>, TError, void, TContext>;
export type RetrainModelMutationResult = NonNullable<Awaited<ReturnType<typeof retrainModel>>>;
export type RetrainModelMutationError = ErrorType<unknown>;
/**
* @summary Retrain model with actual data
*/
export declare const useRetrainModel: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof retrainModel>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof retrainModel>>, TError, void, TContext>;
export declare const getGetSalesSummaryUrl: () => string;
/**
 * @summary Get sales dashboard summary KPIs
 */
export declare const getSalesSummary: (options?: RequestInit) => Promise<SalesSummary>;
export declare const getGetSalesSummaryQueryKey: () => readonly ["/api/sales/summary"];
export declare const getGetSalesSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getSalesSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSalesSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getSalesSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetSalesSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getSalesSummary>>>;
export type GetSalesSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get sales dashboard summary KPIs
 */
export declare function useGetSalesSummary<TData = Awaited<ReturnType<typeof getSalesSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSalesSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetProductionPlanUrl: () => string;
/**
 * @summary Get current production plan
 */
export declare const getProductionPlan: (options?: RequestInit) => Promise<ProductionPlan>;
export declare const getGetProductionPlanQueryKey: () => readonly ["/api/production/plan"];
export declare const getGetProductionPlanQueryOptions: <TData = Awaited<ReturnType<typeof getProductionPlan>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionPlan>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductionPlan>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductionPlanQueryResult = NonNullable<Awaited<ReturnType<typeof getProductionPlan>>>;
export type GetProductionPlanQueryError = ErrorType<unknown>;
/**
 * @summary Get current production plan
 */
export declare function useGetProductionPlan<TData = Awaited<ReturnType<typeof getProductionPlan>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionPlan>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGenerateProductionPlanUrl: () => string;
/**
 * @summary Generate production plan from forecast
 */
export declare const generateProductionPlan: (generateProductionPlanInput?: GenerateProductionPlanInput, options?: RequestInit) => Promise<ProductionPlan>;
export declare const getGenerateProductionPlanMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateProductionPlan>>, TError, {
        data?: BodyType<GenerateProductionPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof generateProductionPlan>>, TError, {
    data?: BodyType<GenerateProductionPlanInput>;
}, TContext>;
export type GenerateProductionPlanMutationResult = NonNullable<Awaited<ReturnType<typeof generateProductionPlan>>>;
export type GenerateProductionPlanMutationBody = BodyType<GenerateProductionPlanInput> | undefined;
export type GenerateProductionPlanMutationError = ErrorType<unknown>;
/**
* @summary Generate production plan from forecast
*/
export declare const useGenerateProductionPlan: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof generateProductionPlan>>, TError, {
        data?: BodyType<GenerateProductionPlanInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof generateProductionPlan>>, TError, {
    data?: BodyType<GenerateProductionPlanInput>;
}, TContext>;
export declare const getGetBOMUrl: () => string;
/**
 * @summary Get Bill of Materials
 */
export declare const getBOM: (options?: RequestInit) => Promise<BOMItem[]>;
export declare const getGetBOMQueryKey: () => readonly ["/api/production/bom"];
export declare const getGetBOMQueryOptions: <TData = Awaited<ReturnType<typeof getBOM>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBOM>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBOM>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBOMQueryResult = NonNullable<Awaited<ReturnType<typeof getBOM>>>;
export type GetBOMQueryError = ErrorType<unknown>;
/**
 * @summary Get Bill of Materials
 */
export declare function useGetBOM<TData = Awaited<ReturnType<typeof getBOM>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBOM>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetProductionRequirementsUrl: () => string;
/**
 * @summary Get material requirements
 */
export declare const getProductionRequirements: (options?: RequestInit) => Promise<MaterialRequirement[]>;
export declare const getGetProductionRequirementsQueryKey: () => readonly ["/api/production/requirements"];
export declare const getGetProductionRequirementsQueryOptions: <TData = Awaited<ReturnType<typeof getProductionRequirements>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionRequirements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductionRequirements>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductionRequirementsQueryResult = NonNullable<Awaited<ReturnType<typeof getProductionRequirements>>>;
export type GetProductionRequirementsQueryError = ErrorType<unknown>;
/**
 * @summary Get material requirements
 */
export declare function useGetProductionRequirements<TData = Awaited<ReturnType<typeof getProductionRequirements>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionRequirements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getStartProductionUrl: () => string;
/**
 * @summary Start production run
 */
export declare const startProduction: (options?: RequestInit) => Promise<ProductionPlan>;
export declare const getStartProductionMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof startProduction>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof startProduction>>, TError, void, TContext>;
export type StartProductionMutationResult = NonNullable<Awaited<ReturnType<typeof startProduction>>>;
export type StartProductionMutationError = ErrorType<unknown>;
/**
* @summary Start production run
*/
export declare const useStartProduction: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof startProduction>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof startProduction>>, TError, void, TContext>;
export declare const getCompleteProductionUrl: () => string;
/**
 * @summary Mark production as complete with yield data
 */
export declare const completeProduction: (completeProductionInput?: CompleteProductionInput, options?: RequestInit) => Promise<ProductionPlan>;
export declare const getCompleteProductionMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof completeProduction>>, TError, {
        data?: BodyType<CompleteProductionInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof completeProduction>>, TError, {
    data?: BodyType<CompleteProductionInput>;
}, TContext>;
export type CompleteProductionMutationResult = NonNullable<Awaited<ReturnType<typeof completeProduction>>>;
export type CompleteProductionMutationBody = BodyType<CompleteProductionInput> | undefined;
export type CompleteProductionMutationError = ErrorType<unknown>;
/**
* @summary Mark production as complete with yield data
*/
export declare const useCompleteProduction: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof completeProduction>>, TError, {
        data?: BodyType<CompleteProductionInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof completeProduction>>, TError, {
    data?: BodyType<CompleteProductionInput>;
}, TContext>;
export declare const getGetProductionRunsUrl: () => string;
/**
 * @summary Get all historical production runs
 */
export declare const getProductionRuns: (options?: RequestInit) => Promise<ProductionPlan[]>;
export declare const getGetProductionRunsQueryKey: () => readonly ["/api/production/runs"];
export declare const getGetProductionRunsQueryOptions: <TData = Awaited<ReturnType<typeof getProductionRuns>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionRuns>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductionRuns>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductionRunsQueryResult = NonNullable<Awaited<ReturnType<typeof getProductionRuns>>>;
export type GetProductionRunsQueryError = ErrorType<unknown>;
/**
 * @summary Get all historical production runs
 */
export declare function useGetProductionRuns<TData = Awaited<ReturnType<typeof getProductionRuns>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionRuns>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetProductionSummaryUrl: () => string;
/**
 * @summary Get production dashboard summary
 */
export declare const getProductionSummary: (options?: RequestInit) => Promise<ProductionSummary>;
export declare const getGetProductionSummaryQueryKey: () => readonly ["/api/production/summary"];
export declare const getGetProductionSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getProductionSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProductionSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProductionSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getProductionSummary>>>;
export type GetProductionSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get production dashboard summary
 */
export declare function useGetProductionSummary<TData = Awaited<ReturnType<typeof getProductionSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProductionSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetMaterialsUrl: () => string;
/**
 * @summary Get all raw materials
 */
export declare const getMaterials: (options?: RequestInit) => Promise<Material[]>;
export declare const getGetMaterialsQueryKey: () => readonly ["/api/inventory/materials"];
export declare const getGetMaterialsQueryOptions: <TData = Awaited<ReturnType<typeof getMaterials>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMaterials>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getMaterials>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetMaterialsQueryResult = NonNullable<Awaited<ReturnType<typeof getMaterials>>>;
export type GetMaterialsQueryError = ErrorType<unknown>;
/**
 * @summary Get all raw materials
 */
export declare function useGetMaterials<TData = Awaited<ReturnType<typeof getMaterials>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getMaterials>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetFinishedGoodsUrl: () => string;
/**
 * @summary Get finished goods
 */
export declare const getFinishedGoods: (options?: RequestInit) => Promise<FinishedGood[]>;
export declare const getGetFinishedGoodsQueryKey: () => readonly ["/api/inventory/finished-goods"];
export declare const getGetFinishedGoodsQueryOptions: <TData = Awaited<ReturnType<typeof getFinishedGoods>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getFinishedGoods>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getFinishedGoods>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetFinishedGoodsQueryResult = NonNullable<Awaited<ReturnType<typeof getFinishedGoods>>>;
export type GetFinishedGoodsQueryError = ErrorType<unknown>;
/**
 * @summary Get finished goods
 */
export declare function useGetFinishedGoods<TData = Awaited<ReturnType<typeof getFinishedGoods>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getFinishedGoods>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetInventoryGapsUrl: () => string;
/**
 * @summary Get inventory gaps / shortages
 */
export declare const getInventoryGaps: (options?: RequestInit) => Promise<InventoryGap[]>;
export declare const getGetInventoryGapsQueryKey: () => readonly ["/api/inventory/gaps"];
export declare const getGetInventoryGapsQueryOptions: <TData = Awaited<ReturnType<typeof getInventoryGaps>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventoryGaps>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getInventoryGaps>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetInventoryGapsQueryResult = NonNullable<Awaited<ReturnType<typeof getInventoryGaps>>>;
export type GetInventoryGapsQueryError = ErrorType<unknown>;
/**
 * @summary Get inventory gaps / shortages
 */
export declare function useGetInventoryGaps<TData = Awaited<ReturnType<typeof getInventoryGaps>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventoryGaps>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCheckInventorySufficiencyUrl: () => string;
/**
 * @summary Check material sufficiency against requirements
 */
export declare const checkInventorySufficiency: (options?: RequestInit) => Promise<SufficiencyResult>;
export declare const getCheckInventorySufficiencyMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof checkInventorySufficiency>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof checkInventorySufficiency>>, TError, void, TContext>;
export type CheckInventorySufficiencyMutationResult = NonNullable<Awaited<ReturnType<typeof checkInventorySufficiency>>>;
export type CheckInventorySufficiencyMutationError = ErrorType<unknown>;
/**
* @summary Check material sufficiency against requirements
*/
export declare const useCheckInventorySufficiency: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof checkInventorySufficiency>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof checkInventorySufficiency>>, TError, void, TContext>;
export declare const getReceiveMaterialsUrl: () => string;
/**
 * @summary Mark materials as received from supplier
 */
export declare const receiveMaterials: (materialReceiptInput: MaterialReceiptInput, options?: RequestInit) => Promise<SufficiencyResult>;
export declare const getReceiveMaterialsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof receiveMaterials>>, TError, {
        data: BodyType<MaterialReceiptInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof receiveMaterials>>, TError, {
    data: BodyType<MaterialReceiptInput>;
}, TContext>;
export type ReceiveMaterialsMutationResult = NonNullable<Awaited<ReturnType<typeof receiveMaterials>>>;
export type ReceiveMaterialsMutationBody = BodyType<MaterialReceiptInput>;
export type ReceiveMaterialsMutationError = ErrorType<unknown>;
/**
* @summary Mark materials as received from supplier
*/
export declare const useReceiveMaterials: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof receiveMaterials>>, TError, {
        data: BodyType<MaterialReceiptInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof receiveMaterials>>, TError, {
    data: BodyType<MaterialReceiptInput>;
}, TContext>;
export declare const getReconcileInventoryUrl: () => string;
/**
 * @summary Reconcile inventory after production
 */
export declare const reconcileInventory: (options?: RequestInit) => Promise<void>;
export declare const getReconcileInventoryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reconcileInventory>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof reconcileInventory>>, TError, void, TContext>;
export type ReconcileInventoryMutationResult = NonNullable<Awaited<ReturnType<typeof reconcileInventory>>>;
export type ReconcileInventoryMutationError = ErrorType<unknown>;
/**
* @summary Reconcile inventory after production
*/
export declare const useReconcileInventory: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof reconcileInventory>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof reconcileInventory>>, TError, void, TContext>;
export declare const getGetInventoryMovementsUrl: () => string;
/**
 * @summary Get inventory movement log
 */
export declare const getInventoryMovements: (options?: RequestInit) => Promise<InventoryMovement[]>;
export declare const getGetInventoryMovementsQueryKey: () => readonly ["/api/inventory/movements"];
export declare const getGetInventoryMovementsQueryOptions: <TData = Awaited<ReturnType<typeof getInventoryMovements>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventoryMovements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getInventoryMovements>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetInventoryMovementsQueryResult = NonNullable<Awaited<ReturnType<typeof getInventoryMovements>>>;
export type GetInventoryMovementsQueryError = ErrorType<unknown>;
/**
 * @summary Get inventory movement log
 */
export declare function useGetInventoryMovements<TData = Awaited<ReturnType<typeof getInventoryMovements>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventoryMovements>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetStockProjectionUrl: () => string;
/**
 * @summary Project stock levels after current production run completes
 */
export declare const getStockProjection: (options?: RequestInit) => Promise<StockProjectionItem[]>;
export declare const getGetStockProjectionQueryKey: () => readonly ["/api/inventory/projection"];
export declare const getGetStockProjectionQueryOptions: <TData = Awaited<ReturnType<typeof getStockProjection>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStockProjection>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getStockProjection>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetStockProjectionQueryResult = NonNullable<Awaited<ReturnType<typeof getStockProjection>>>;
export type GetStockProjectionQueryError = ErrorType<unknown>;
/**
 * @summary Project stock levels after current production run completes
 */
export declare function useGetStockProjection<TData = Awaited<ReturnType<typeof getStockProjection>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getStockProjection>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetInventorySummaryUrl: () => string;
/**
 * @summary Get inventory dashboard summary
 */
export declare const getInventorySummary: (options?: RequestInit) => Promise<InventorySummary>;
export declare const getGetInventorySummaryQueryKey: () => readonly ["/api/inventory/summary"];
export declare const getGetInventorySummaryQueryOptions: <TData = Awaited<ReturnType<typeof getInventorySummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventorySummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getInventorySummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetInventorySummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getInventorySummary>>>;
export type GetInventorySummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get inventory dashboard summary
 */
export declare function useGetInventorySummary<TData = Awaited<ReturnType<typeof getInventorySummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getInventorySummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetSuppliersUrl: () => string;
/**
 * @summary Get supplier directory
 */
export declare const getSuppliers: (options?: RequestInit) => Promise<Supplier[]>;
export declare const getGetSuppliersQueryKey: () => readonly ["/api/supplier/suppliers"];
export declare const getGetSuppliersQueryOptions: <TData = Awaited<ReturnType<typeof getSuppliers>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSuppliers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getSuppliers>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetSuppliersQueryResult = NonNullable<Awaited<ReturnType<typeof getSuppliers>>>;
export type GetSuppliersQueryError = ErrorType<unknown>;
/**
 * @summary Get supplier directory
 */
export declare function useGetSuppliers<TData = Awaited<ReturnType<typeof getSuppliers>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSuppliers>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getBulkGeneratePOsUrl: () => string;
/**
 * @summary Auto-generate draft POs for all pending procurement requests
 */
export declare const bulkGeneratePOs: (options?: RequestInit) => Promise<BulkPOResult>;
export declare const getBulkGeneratePOsMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkGeneratePOs>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof bulkGeneratePOs>>, TError, void, TContext>;
export type BulkGeneratePOsMutationResult = NonNullable<Awaited<ReturnType<typeof bulkGeneratePOs>>>;
export type BulkGeneratePOsMutationError = ErrorType<unknown>;
/**
* @summary Auto-generate draft POs for all pending procurement requests
*/
export declare const useBulkGeneratePOs: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof bulkGeneratePOs>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof bulkGeneratePOs>>, TError, void, TContext>;
export declare const getGetPurchaseOrdersUrl: () => string;
/**
 * @summary Get all purchase orders
 */
export declare const getPurchaseOrders: (options?: RequestInit) => Promise<PurchaseOrder[]>;
export declare const getGetPurchaseOrdersQueryKey: () => readonly ["/api/supplier/purchase-orders"];
export declare const getGetPurchaseOrdersQueryOptions: <TData = Awaited<ReturnType<typeof getPurchaseOrders>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPurchaseOrders>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPurchaseOrders>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPurchaseOrdersQueryResult = NonNullable<Awaited<ReturnType<typeof getPurchaseOrders>>>;
export type GetPurchaseOrdersQueryError = ErrorType<unknown>;
/**
 * @summary Get all purchase orders
 */
export declare function useGetPurchaseOrders<TData = Awaited<ReturnType<typeof getPurchaseOrders>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPurchaseOrders>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getCreatePurchaseOrderUrl: () => string;
/**
 * @summary Create a purchase order
 */
export declare const createPurchaseOrder: (purchaseOrderInput: PurchaseOrderInput, options?: RequestInit) => Promise<PurchaseOrder>;
export declare const getCreatePurchaseOrderMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPurchaseOrder>>, TError, {
        data: BodyType<PurchaseOrderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof createPurchaseOrder>>, TError, {
    data: BodyType<PurchaseOrderInput>;
}, TContext>;
export type CreatePurchaseOrderMutationResult = NonNullable<Awaited<ReturnType<typeof createPurchaseOrder>>>;
export type CreatePurchaseOrderMutationBody = BodyType<PurchaseOrderInput>;
export type CreatePurchaseOrderMutationError = ErrorType<unknown>;
/**
* @summary Create a purchase order
*/
export declare const useCreatePurchaseOrder: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof createPurchaseOrder>>, TError, {
        data: BodyType<PurchaseOrderInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof createPurchaseOrder>>, TError, {
    data: BodyType<PurchaseOrderInput>;
}, TContext>;
export declare const getSubmitPurchaseOrderUrl: (id: number) => string;
/**
 * @summary Submit PO for finance approval
 */
export declare const submitPurchaseOrder: (id: number, options?: RequestInit) => Promise<PurchaseOrder>;
export declare const getSubmitPurchaseOrderMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPurchaseOrder>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof submitPurchaseOrder>>, TError, {
    id: number;
}, TContext>;
export type SubmitPurchaseOrderMutationResult = NonNullable<Awaited<ReturnType<typeof submitPurchaseOrder>>>;
export type SubmitPurchaseOrderMutationError = ErrorType<unknown>;
/**
* @summary Submit PO for finance approval
*/
export declare const useSubmitPurchaseOrder: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof submitPurchaseOrder>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof submitPurchaseOrder>>, TError, {
    id: number;
}, TContext>;
export declare const getConfirmDeliveryUrl: (id: number) => string;
/**
 * @summary Confirm delivery of purchase order
 */
export declare const confirmDelivery: (id: number, options?: RequestInit) => Promise<PurchaseOrder>;
export declare const getConfirmDeliveryMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof confirmDelivery>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof confirmDelivery>>, TError, {
    id: number;
}, TContext>;
export type ConfirmDeliveryMutationResult = NonNullable<Awaited<ReturnType<typeof confirmDelivery>>>;
export type ConfirmDeliveryMutationError = ErrorType<unknown>;
/**
* @summary Confirm delivery of purchase order
*/
export declare const useConfirmDelivery: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof confirmDelivery>>, TError, {
        id: number;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof confirmDelivery>>, TError, {
    id: number;
}, TContext>;
export declare const getGetProcurementRequestsUrl: () => string;
/**
 * @summary Get procurement requests from orchestrator
 */
export declare const getProcurementRequests: (options?: RequestInit) => Promise<ProcurementRequest[]>;
export declare const getGetProcurementRequestsQueryKey: () => readonly ["/api/supplier/procurement-requests"];
export declare const getGetProcurementRequestsQueryOptions: <TData = Awaited<ReturnType<typeof getProcurementRequests>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProcurementRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getProcurementRequests>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetProcurementRequestsQueryResult = NonNullable<Awaited<ReturnType<typeof getProcurementRequests>>>;
export type GetProcurementRequestsQueryError = ErrorType<unknown>;
/**
 * @summary Get procurement requests from orchestrator
 */
export declare function useGetProcurementRequests<TData = Awaited<ReturnType<typeof getProcurementRequests>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getProcurementRequests>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetSupplierSummaryUrl: () => string;
/**
 * @summary Get supplier dashboard summary
 */
export declare const getSupplierSummary: (options?: RequestInit) => Promise<SupplierSummary>;
export declare const getGetSupplierSummaryQueryKey: () => readonly ["/api/supplier/summary"];
export declare const getGetSupplierSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getSupplierSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSupplierSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getSupplierSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetSupplierSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getSupplierSummary>>>;
export type GetSupplierSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get supplier dashboard summary
 */
export declare function useGetSupplierSummary<TData = Awaited<ReturnType<typeof getSupplierSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getSupplierSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetBudgetUrl: () => string;
/**
 * @summary Get budget overview
 */
export declare const getBudget: (options?: RequestInit) => Promise<Budget>;
export declare const getGetBudgetQueryKey: () => readonly ["/api/finance/budget"];
export declare const getGetBudgetQueryOptions: <TData = Awaited<ReturnType<typeof getBudget>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBudget>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getBudget>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetBudgetQueryResult = NonNullable<Awaited<ReturnType<typeof getBudget>>>;
export type GetBudgetQueryError = ErrorType<unknown>;
/**
 * @summary Get budget overview
 */
export declare function useGetBudget<TData = Awaited<ReturnType<typeof getBudget>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getBudget>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getUpdateBudgetUrl: () => string;
/**
 * @summary Update budget allocation
 */
export declare const updateBudget: (budgetUpdate: BudgetUpdate, options?: RequestInit) => Promise<Budget>;
export declare const getUpdateBudgetMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBudget>>, TError, {
        data: BodyType<BudgetUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof updateBudget>>, TError, {
    data: BodyType<BudgetUpdate>;
}, TContext>;
export type UpdateBudgetMutationResult = NonNullable<Awaited<ReturnType<typeof updateBudget>>>;
export type UpdateBudgetMutationBody = BodyType<BudgetUpdate>;
export type UpdateBudgetMutationError = ErrorType<unknown>;
/**
* @summary Update budget allocation
*/
export declare const useUpdateBudget: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof updateBudget>>, TError, {
        data: BodyType<BudgetUpdate>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof updateBudget>>, TError, {
    data: BodyType<BudgetUpdate>;
}, TContext>;
export declare const getGetTransactionsUrl: () => string;
/**
 * @summary Get financial transactions
 */
export declare const getTransactions: (options?: RequestInit) => Promise<Transaction[]>;
export declare const getGetTransactionsQueryKey: () => readonly ["/api/finance/transactions"];
export declare const getGetTransactionsQueryOptions: <TData = Awaited<ReturnType<typeof getTransactions>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getTransactions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getTransactions>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetTransactionsQueryResult = NonNullable<Awaited<ReturnType<typeof getTransactions>>>;
export type GetTransactionsQueryError = ErrorType<unknown>;
/**
 * @summary Get financial transactions
 */
export declare function useGetTransactions<TData = Awaited<ReturnType<typeof getTransactions>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getTransactions>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetPOApprovalsUrl: () => string;
/**
 * @summary Get POs pending financial approval
 */
export declare const getPOApprovals: (options?: RequestInit) => Promise<PurchaseOrder[]>;
export declare const getGetPOApprovalsQueryKey: () => readonly ["/api/finance/po-approvals"];
export declare const getGetPOApprovalsQueryOptions: <TData = Awaited<ReturnType<typeof getPOApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPOApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getPOApprovals>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetPOApprovalsQueryResult = NonNullable<Awaited<ReturnType<typeof getPOApprovals>>>;
export type GetPOApprovalsQueryError = ErrorType<unknown>;
/**
 * @summary Get POs pending financial approval
 */
export declare function useGetPOApprovals<TData = Awaited<ReturnType<typeof getPOApprovals>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getPOApprovals>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getApprovePOUrl: (id: number) => string;
/**
 * @summary Approve or reject a PO financially
 */
export declare const approvePO: (id: number, pOApprovalInput: POApprovalInput, options?: RequestInit) => Promise<PurchaseOrder>;
export declare const getApprovePOMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approvePO>>, TError, {
        id: number;
        data: BodyType<POApprovalInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof approvePO>>, TError, {
    id: number;
    data: BodyType<POApprovalInput>;
}, TContext>;
export type ApprovePOMutationResult = NonNullable<Awaited<ReturnType<typeof approvePO>>>;
export type ApprovePOMutationBody = BodyType<POApprovalInput>;
export type ApprovePOMutationError = ErrorType<unknown>;
/**
* @summary Approve or reject a PO financially
*/
export declare const useApprovePO: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof approvePO>>, TError, {
        id: number;
        data: BodyType<POApprovalInput>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof approvePO>>, TError, {
    id: number;
    data: BodyType<POApprovalInput>;
}, TContext>;
export declare const getGetFinanceSummaryUrl: () => string;
/**
 * @summary Get finance dashboard summary
 */
export declare const getFinanceSummary: (options?: RequestInit) => Promise<FinanceSummary>;
export declare const getGetFinanceSummaryQueryKey: () => readonly ["/api/finance/summary"];
export declare const getGetFinanceSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getFinanceSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getFinanceSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getFinanceSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetFinanceSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getFinanceSummary>>>;
export type GetFinanceSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get finance dashboard summary
 */
export declare function useGetFinanceSummary<TData = Awaited<ReturnType<typeof getFinanceSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getFinanceSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetEmployeesUrl: () => string;
/**
 * @summary Get employee directory
 */
export declare const getEmployees: (options?: RequestInit) => Promise<Employee[]>;
export declare const getGetEmployeesQueryKey: () => readonly ["/api/hr/employees"];
export declare const getGetEmployeesQueryOptions: <TData = Awaited<ReturnType<typeof getEmployees>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getEmployees>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getEmployees>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetEmployeesQueryResult = NonNullable<Awaited<ReturnType<typeof getEmployees>>>;
export type GetEmployeesQueryError = ErrorType<unknown>;
/**
 * @summary Get employee directory
 */
export declare function useGetEmployees<TData = Awaited<ReturnType<typeof getEmployees>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getEmployees>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetWorkforceAllocationUrl: () => string;
/**
 * @summary Get workforce allocation
 */
export declare const getWorkforceAllocation: (options?: RequestInit) => Promise<WorkforceAllocation>;
export declare const getGetWorkforceAllocationQueryKey: () => readonly ["/api/hr/workforce-allocation"];
export declare const getGetWorkforceAllocationQueryOptions: <TData = Awaited<ReturnType<typeof getWorkforceAllocation>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkforceAllocation>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getWorkforceAllocation>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetWorkforceAllocationQueryResult = NonNullable<Awaited<ReturnType<typeof getWorkforceAllocation>>>;
export type GetWorkforceAllocationQueryError = ErrorType<unknown>;
/**
 * @summary Get workforce allocation
 */
export declare function useGetWorkforceAllocation<TData = Awaited<ReturnType<typeof getWorkforceAllocation>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getWorkforceAllocation>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getAllocateWorkforceUrl: () => string;
/**
 * @summary Allocate workforce to production
 */
export declare const allocateWorkforce: (options?: RequestInit) => Promise<WorkforceAllocation>;
export declare const getAllocateWorkforceMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof allocateWorkforce>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof allocateWorkforce>>, TError, void, TContext>;
export type AllocateWorkforceMutationResult = NonNullable<Awaited<ReturnType<typeof allocateWorkforce>>>;
export type AllocateWorkforceMutationError = ErrorType<unknown>;
/**
* @summary Allocate workforce to production
*/
export declare const useAllocateWorkforce: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof allocateWorkforce>>, TError, void, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof allocateWorkforce>>, TError, void, TContext>;
export declare const getGetHRSummaryUrl: () => string;
/**
 * @summary Get HR dashboard summary
 */
export declare const getHRSummary: (options?: RequestInit) => Promise<HRSummary>;
export declare const getGetHRSummaryQueryKey: () => readonly ["/api/hr/summary"];
export declare const getGetHRSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getHRSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHRSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getHRSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetHRSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getHRSummary>>>;
export type GetHRSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get HR dashboard summary
 */
export declare function useGetHRSummary<TData = Awaited<ReturnType<typeof getHRSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getHRSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export declare const getGetExplanationUrl: () => string;
/**
 * @summary Get natural language explanation of current system state
 */
export declare const getExplanation: (explanationRequest: ExplanationRequest, options?: RequestInit) => Promise<ExplanationResponse>;
export declare const getGetExplanationMutationOptions: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getExplanation>>, TError, {
        data: BodyType<ExplanationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationOptions<Awaited<ReturnType<typeof getExplanation>>, TError, {
    data: BodyType<ExplanationRequest>;
}, TContext>;
export type GetExplanationMutationResult = NonNullable<Awaited<ReturnType<typeof getExplanation>>>;
export type GetExplanationMutationBody = BodyType<ExplanationRequest>;
export type GetExplanationMutationError = ErrorType<unknown>;
/**
* @summary Get natural language explanation of current system state
*/
export declare const useGetExplanation: <TError = ErrorType<unknown>, TContext = unknown>(options?: {
    mutation?: UseMutationOptions<Awaited<ReturnType<typeof getExplanation>>, TError, {
        data: BodyType<ExplanationRequest>;
    }, TContext>;
    request?: SecondParameter<typeof customFetch>;
}) => UseMutationResult<Awaited<ReturnType<typeof getExplanation>>, TError, {
    data: BodyType<ExplanationRequest>;
}, TContext>;
export declare const getGetLLMSummaryUrl: () => string;
/**
 * @summary Get executive summary of current ERP state
 */
export declare const getLLMSummary: (options?: RequestInit) => Promise<ExplanationResponse>;
export declare const getGetLLMSummaryQueryKey: () => readonly ["/api/llm/summary"];
export declare const getGetLLMSummaryQueryOptions: <TData = Awaited<ReturnType<typeof getLLMSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getLLMSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}) => UseQueryOptions<Awaited<ReturnType<typeof getLLMSummary>>, TError, TData> & {
    queryKey: QueryKey;
};
export type GetLLMSummaryQueryResult = NonNullable<Awaited<ReturnType<typeof getLLMSummary>>>;
export type GetLLMSummaryQueryError = ErrorType<unknown>;
/**
 * @summary Get executive summary of current ERP state
 */
export declare function useGetLLMSummary<TData = Awaited<ReturnType<typeof getLLMSummary>>, TError = ErrorType<unknown>>(options?: {
    query?: UseQueryOptions<Awaited<ReturnType<typeof getLLMSummary>>, TError, TData>;
    request?: SecondParameter<typeof customFetch>;
}): UseQueryResult<TData, TError> & {
    queryKey: QueryKey;
};
export {};
//# sourceMappingURL=api.d.ts.map