// Putting things in places, for Match and Label: drag a card onto a place, or pick a card and then
// a place (with the keyboard, or a tap). Each card goes in one place at most; a place holds one card.

import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@scholarkit/i18n";
import { GripVertical, X } from "lucide-react";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

/** For each place, the card in it, or null. */
export type Placed = Array<number | null>;

/** `card` put in `place`: out of any other place first. */
export function place(placed: Placed, card: number, at: number): Placed {
  return placed.map((one, n) => (n === at ? card : one === card ? null : one));
}

/** `place` emptied. */
export const empty = (placed: Placed, at: number): Placed =>
  placed.map((one, n) => (n === at ? null : one));

interface Shared {
  cards: string[];
  placed: Placed;
  picked: number | null;
  disabled: boolean;
  pick: (card: number | null) => void;
  drop: (card: number, at: number) => void;
  clear: (at: number) => void;
}

const Context = createContext<Shared | null>(null);
const useShared = () => useContext(Context)!;

/** The cards and places of one question. */
export function Placer({
  cards,
  placed,
  onChange,
  disabled = false,
  children,
}: {
  cards: string[];
  placed: Placed;
  onChange: (placed: Placed) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  // A drag ends in a click on the card: that click isn't a pick.
  const dragging = useRef(false);
  // Dragging is for the pointer; the keyboard picks a card, then a place.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const shared: Shared = {
    cards,
    placed,
    picked,
    disabled,
    pick: (card) => {
      if (!dragging.current) setPicked(card);
    },
    drop: (card, at) => {
      onChange(place(placed, card, at));
      setPicked(null);
    },
    clear: (at) => onChange(empty(placed, at)),
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setTimeout(() => {
      dragging.current = false;
    });
    const card = Number(String(active.id).slice(5));
    if (over) shared.drop(card, Number(String(over.id).slice(6)));
  };
  return (
    <Context value={shared}>
      <DndContext
        sensors={sensors}
        onDragStart={() => {
          dragging.current = true;
        }}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          dragging.current = false;
        }}
      >
        {children}
      </DndContext>
    </Context>
  );
}

/** A card to place. */
function Card({ card }: { card: number }) {
  const { cards, placed, picked, disabled, pick } = useShared();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `card-${card}`,
    disabled,
  });
  const used = placed.includes(card);
  const style: CSSProperties = { transform: CSS.Translate.toString(transform) };
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      type="button"
      className="sk-quiz-card"
      data-used={used || undefined}
      data-lifted={isDragging || undefined}
      aria-pressed={picked === card}
      style={style}
      disabled={disabled}
      onClick={() => pick(picked === card ? null : card)}
    >
      <GripVertical size={14} aria-hidden />
      {cards[card]}
    </button>
  );
}

/** The cards not yet placed, and the placed ones dimmed. */
export function Tray({ label }: { label: string }) {
  const { cards } = useShared();
  return (
    <div className="sk-quiz-tray" role="group" aria-label={label}>
      <span className="sk-quiz-tray-label">{label}</span>
      {cards.map((_, n) => (
        <Card key={n} card={n} />
      ))}
    </div>
  );
}

/** A place: shows its card, takes a dropped or picked one. */
export function Place({
  at,
  name,
  style,
  right,
}: {
  at: number;
  /** What the place is, for screen readers: "Gap 2", or the term it pairs with. */
  name: string;
  style?: CSSProperties;
  /** After marking: whether the card here is the right one. */
  right?: boolean;
}) {
  const { cards, placed, picked, disabled, drop, clear } = useShared();
  const { setNodeRef, isOver } = useDroppable({ id: `place-${at}`, disabled });
  const card = placed[at] ?? null;
  return (
    <span
      ref={setNodeRef}
      className="sk-quiz-place"
      data-over={isOver || undefined}
      data-filled={card !== null || undefined}
      data-right={right === undefined ? undefined : String(right)}
      style={style}
    >
      {card === null ? (
        <button
          type="button"
          className="sk-quiz-place-empty"
          disabled={disabled || picked === null}
          aria-label={
            picked === null
              ? t("{place}: empty", { place: name })
              : t("Put {card} at {place}", { card: cards[picked]!, place: name })
          }
          onClick={() => picked !== null && drop(picked, at)}
        >
          {picked === null ? t("Drop here") : t("Put it here")}
        </button>
      ) : (
        <span className="sk-quiz-place-card">
          <span>{cards[card]}</span>
          {!disabled && (
            <button
              type="button"
              className="sk-quiz-place-clear"
              aria-label={t("Take {card} out of {place}", {
                card: cards[card]!,
                place: name,
              })}
              onClick={() => (picked !== null ? drop(picked, at) : clear(at))}
            >
              <X size={12} aria-hidden />
            </button>
          )}
        </span>
      )}
    </span>
  );
}
