export interface Next { label: string; go: () => void }

/** The way on once a card is done, next to or in place of its Log button. */
export const NextButton = ({ next, disabled }: { next: Next; disabled?: boolean }) => (
  <button type="button" className="btn big primary next" disabled={disabled} onClick={next.go}>{next.label}</button>
)
