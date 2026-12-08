import { createContext } from 'react'

export type RadioValue = string | number | boolean

export interface RadioGroupContextValue {
  name: string
  value: RadioValue | null
  disabled: boolean
  error: boolean
  select: (value: RadioValue) => void
}

export const RadioGroupContext = createContext<RadioGroupContextValue | null>(null)
