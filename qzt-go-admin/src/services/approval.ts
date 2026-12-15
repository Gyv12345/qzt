import request from '../utils/request'
import type {
  AddSignPayload,
  ApprovalFlow,
  ApprovalFlowDetail,
  ApprovalFlowPayload,
  ApprovalInstance,
  ApprovalInstanceDetail,
  ApprovalInstanceGraph,
  ApprovalTask,
  FormField,
  ResourceSummary,
  ReturnBackPayload,
  SaveDesignRequest,
  TransferPayload,
} from '../types/approval'
import type { PageParams } from '../types'

/** 审批模块分页结构(与 CRM 相同,只有 list+total) */
export interface ApprovalPageResult<T> {
  list: T[]
  total: number
}

// ---------- 审批流程 ----------

export const listApprovalFlows = (params?: PageParams) =>
  request.get<unknown, ApprovalPageResult<ApprovalFlow>>('/approval/flows', { params })

/** 按表单类型获取审批流程(不存在则自动创建预置流程);formKey 仅 OA_CUSTOM 按模板细分 */
export const getFlowByFormType = (formType: string, formKey?: string) =>
  request.get<unknown, ApprovalFlow>('/approval/flows/by-type', {
    params: { form_type: formType, ...(formKey ? { form_key: formKey } : {}) },
  })

export const getApprovalFlow = (id: number) =>
  request.get<unknown, ApprovalFlowDetail>(`/approval/flows/${id}`)

export const createApprovalFlow = (data: ApprovalFlowPayload) =>
  request.post('/approval/flows', data)

/** 启用/禁用流程 */
export const setApprovalFlowEnable = (id: number, enable: number) =>
  request.put(`/approval/flows/${id}/enable`, { enable })

/** 保存流程设计(节点图,每次保存创建新版本) */
export const saveApprovalFlowDesign = (id: number, data: SaveDesignRequest) =>
  request.put(`/approval/flows/${id}/design`, data)

/** 审批条件字段元数据(固定+自定义,供流程设计器条件下拉用);formKey 仅 OA_CUSTOM 按模板 */
export const getFormFields = (formType: string, formKey?: string) =>
  request.get<unknown, { fields: FormField[] }>('/approval/flows/form-fields', {
    params: { form_type: formType, ...(formKey ? { form_key: formKey } : {}) },
  })

// ---------- 审批实例 ----------

export const listMyTodos = (params?: PageParams) =>
  request.get<unknown, ApprovalPageResult<ApprovalTask>>('/approval/todos', { params })

/** 已办返回任务结构(含 instance enrichment;我的操作在 task.action,意见在实例 records 里) */
export const listMyProcessed = (params?: PageParams) =>
  request.get<unknown, ApprovalPageResult<ApprovalTask>>('/approval/processed', { params })

export const listMyInitiated = (params?: PageParams) =>
  request.get<unknown, ApprovalPageResult<ApprovalInstance>>('/approval/initiated', { params })

/** 按业务资源查最近一次审批实例详情(form_type + resource_id) */
export const getApprovalInstanceByResource = (formType: string, resourceId: number) =>
  request.get<unknown, ApprovalInstance>(`/approval/instances/by-resource?form_type=${formType}&resource_id=${resourceId}`)

export const getApprovalInstance = (id: number) =>
  request.get<unknown, ApprovalInstanceDetail>(`/approval/instances/${id}`)

/** 审批原单摘要(详情抽屉展示原单内容) */
export const getInstanceResource = (id: number) =>
  request.get<unknown, ResourceSummary>(`/approval/instances/${id}/resource`)

/** 撤回审批(无请求体) */
export const revokeApprovalInstance = (id: number) =>
  request.put(`/approval/instances/${id}/revoke`)

/** 实例流程图(按实例绑定的流程版本,含已走/当前轨迹) */
export const getInstanceGraph = (id: number) =>
  request.get<unknown, ApprovalInstanceGraph>(`/approval/instances/${id}/graph`)

// ---------- 审批操作 ----------

/** 转办/委托审批任务(TRANSFER=让渡出队;DELEGATE=受托代审,责任仍在委托人) */
export const transferTask = (data: TransferPayload) =>
  request.post('/approval/actions/transfer', data)

/** 加签:before=被加签人先审再回到我;after=我审完顺延 */
export const addSignTask = (data: AddSignPayload) =>
  request.post('/approval/actions/add-sign', data)

/** 减签(撤掉该加签任务) */
export const removeSignTask = (taskId: number) =>
  request.post('/approval/actions/remove-sign', { task_id: taskId })

/** 退回到指定节点 */
export const returnBackTask = (data: ReturnBackPayload) =>
  request.post('/approval/actions/return-back', data)

// ---------- 审批操作 ----------

export const approveTask = (taskId: number, comment?: string) =>
  request.post('/approval/actions/approve', { task_id: taskId, comment })

export const rejectTask = (taskId: number, comment: string) =>
  request.post('/approval/actions/reject', { task_id: taskId, comment })

/** 提交审批 */
export const pushApproval = (data: {
  form_type: string
  resource_id: number
  comment?: string
  execute_timing?: string
}) => request.post('/approval/actions/push', data)
