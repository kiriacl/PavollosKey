import type { ReactNode, Ref } from 'react'
import { Icon, type IconName } from './Icon'

export function ModuleHeading({ title, icon, description, headingRef, children }: {
  title: string
  icon: IconName
  description: string
  headingRef?: Ref<HTMLHeadingElement>
  children?: ReactNode
}) {
  return (
    <header className="module-heading">
      <span className="module-heading-icon"><Icon name={icon} size={24} /></span>
      <div className="module-heading-copy">
        <h1 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </header>
  )
}

export function OperationHeading({ title, icon, children }: {
  title: string
  icon: IconName
  children?: ReactNode
}) {
  return (
    <header className="operation-heading">
      <span className="operation-heading-icon"><Icon name={icon} size={18} /></span>
      <h2>{title}</h2>
      {children}
    </header>
  )
}
