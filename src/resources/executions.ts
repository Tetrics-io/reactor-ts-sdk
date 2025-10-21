import type { Address } from 'viem'
import { recoverTypedDataAddress } from 'viem'
import type { HttpClient } from '../clients/httpClient'
import type {
  ActionStep,
  ExecutionMode,
  ExecutionReceipt,
  NormalizedTypedData,
  PermitSignaturePayload,
  PreparedPermitData,
  ServerTypedData,
  ValidationReport,
} from '../types'
import type { DirectExecutionPayload, PermitPreparationPayload, RelayedExecutionPayload } from '../types'
import { normalizeActionSteps } from '../utils/chain'
import { normalizeServerTypedData } from '../utils/typedData'
import { TetricsClientError } from '../errors/tetricsError'
import { signPermit2TypedData } from '../utils/permit2'

export const validateActionPlan = (client: HttpClient, steps: ActionStep[]): Promise<ValidationReport> =>
  client.request('/validate', {
    method: 'POST',
    body: JSON.stringify({ actions: normalizeActionSteps(steps) }),
  })

export const preparePermitPayload = (
  client: HttpClient,
  steps: ActionStep[],
  userAddress: Address | string,
): Promise<PermitSignaturePayload> =>
  client.request('/permit2/signature', {
    method: 'POST',
    body: JSON.stringify({
      actions: normalizeActionSteps(steps),
      user_address: userAddress,
    } satisfies PermitPreparationPayload),
  })

export const assemblePreparedPermit = (raw: PermitSignaturePayload): PreparedPermitData => {
  const normalizedTypedData = normalizeServerTypedData(raw.typed_data)
  const primaryType = raw.typed_data.primaryType ?? raw.typed_data.primary_type
  const requiresPermit = primaryType !== 'NoPermit'
  return { ...raw, normalizedTypedData, requiresPermit }
}

export const executeDirect = (
  client: HttpClient,
  payload: {
    name: string
    steps: ActionStep[]
    userAddress?: Address | string
    executionMode?: ExecutionMode
  },
): Promise<ExecutionReceipt> =>
  client.request('/execute/direct', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      actions: normalizeActionSteps(payload.steps),
      user_address: payload.userAddress,
      execution_mode: payload.executionMode,
    } satisfies DirectExecutionPayload),
  })

export const executeWithPermit = async (
  client: HttpClient,
  payload: {
    name: string
    steps: ActionStep[]
    typedData: ServerTypedData
    signature: `0x${string}`
    expectedSigner?: Address
  },
): Promise<ExecutionReceipt> => {
  const normalized = normalizeServerTypedData(payload.typedData)

  await assertSignatureMatchesSigner(normalized, payload.signature, payload.expectedSigner)

  const requestBody: RelayedExecutionPayload = {
    name: payload.name,
    actions: normalizeActionSteps(payload.steps),
    user_address:
      payload.expectedSigner ??
      (await recoverTypedDataAddress({
        domain: normalized.domain,
        types: normalized.types,
        primaryType: normalized.primaryType,
        message: normalized.message,
        signature: payload.signature,
      })),
    user_signature: payload.signature,
    signed_typed_data: payload.typedData,
  }

  return client.request('/execute', {
    method: 'POST',
    body: JSON.stringify(requestBody),
  })
}

export const signAndExecute = async (
  client: HttpClient,
  input: {
    name: string
    steps: ActionStep[]
    userPrivateKey: `0x${string}`
    executionMode?: ExecutionMode
  },
): Promise<ExecutionReceipt> => {
  const { privateKeyToAccount } = await import('viem/accounts')
  const account = privateKeyToAccount(input.userPrivateKey)

  const permitPayload = await preparePermitPayload(client, input.steps, account.address)
  const prepared = assemblePreparedPermit(permitPayload)

  if (!prepared.requiresPermit) {
    return executeDirect(client, {
      name: input.name,
      steps: input.steps,
      userAddress: account.address,
      executionMode: input.executionMode ?? 'atomic',
    })
  }

  const signature = signPermit2TypedData(input.userPrivateKey, prepared.typed_data)

  return executeWithPermit(client, {
    name: input.name,
    steps: input.steps,
    typedData: prepared.typed_data,
    signature: signature as `0x${string}`,
    expectedSigner: account.address,
  })
}

const assertSignatureMatchesSigner = async (
  typedData: NormalizedTypedData,
  signature: `0x${string}`,
  expected?: Address,
) => {
  if (!expected) return

  const recovered = await recoverTypedDataAddress({
    domain: typedData.domain,
    types: typedData.types,
    primaryType: typedData.primaryType,
    message: typedData.message,
    signature,
  })

  if (recovered.toLowerCase() !== expected.toLowerCase()) {
    throw new TetricsClientError('Provided signer does not match signature.')
  }
}
