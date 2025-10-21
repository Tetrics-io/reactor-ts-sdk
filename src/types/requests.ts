import type { ActionStep, ExecutionMode, ServerTypedData } from './shared'

export interface ValidateActionsPayload {
  actions: ActionStep[]
}

export interface DirectExecutionPayload {
  name: string
  actions: ActionStep[]
  user_address?: string
  execution_mode?: ExecutionMode
}

export interface RelayedExecutionPayload {
  name: string
  actions: ActionStep[]
  user_address: string
  user_signature: `0x${string}`
  signed_typed_data: ServerTypedData
}

export interface PermitPreparationPayload {
  actions: ActionStep[]
  user_address: string
}
