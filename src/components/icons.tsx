/** A drawing of lines in the colour of the text. What it stands for is named by the button around it. */
const Icon = ({ d }: { d: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <path d={d} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CloseIcon = () => <Icon d="M6 6l12 12M18 6L6 18" />;

const turns = {
  First: "M12 6l-6 6 6 6M18 6l-6 6 6 6",
  Previous: "M15 6l-6 6 6 6",
  Next: "M9 6l6 6-6 6",
  Last: "M6 6l6 6-6 6M12 6l6 6-6 6",
};

/** A button that turns the pages of a list: an arrow, named for a screen reader and on hover. */
export function PageButton({
  name,
  disabled,
  onClick,
}: {
  name: keyof typeof turns;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="chip chip-icon" aria-label={name} title={name} disabled={disabled} onClick={onClick}>
      <Icon d={turns[name]} />
    </button>
  );
}
