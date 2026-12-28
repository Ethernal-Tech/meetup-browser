/** A drawing of lines in the colour of the text. What it stands for is named by the button around it. */
const Icon = ({ d, fill = "none" }: { d: string; fill?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" width="20" height="20" fill={fill} stroke="currentColor" strokeWidth="2">
    <path d={d} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CloseIcon = () => <Icon d="M6 6l12 12M18 6L6 18" />;

export const MicIcon = () => <Icon d="M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3" />;

export const StarIcon = ({ filled }: { filled: boolean }) => (
  <Icon d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z" fill={filled ? "currentColor" : "none"} />
);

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
