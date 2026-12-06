import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { QuizMasterKey } from "@scholarkit/contracts";
import { t } from "@scholarkit/i18n";
import { GripVertical } from "lucide-react";
import { TextWithMath } from "../Tex";

function Step({
  item,
  text,
  place,
  disabled,
  right,
}: {
  item: number;
  text: string;
  place: number;
  disabled?: boolean;
  right?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({
      id: `step-${item}`,
      disabled,
    });
  return (
    <li
      ref={setNodeRef}
      className="sk-quiz-step"
      data-lifted={isDragging || undefined}
      data-right={right === undefined ? undefined : String(right)}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      <span className="sk-quiz-step-number">{place + 1}</span>
      <span className="sk-quiz-grow">
        <TextWithMath text={text} />
      </span>
      {!disabled && <GripVertical size={14} aria-hidden className="sk-quiz-muted" />}
    </li>
  );
}

/** Put in order: drag the steps, or pick one with Space and move it with the arrow keys. */
export function Order({
  items,
  order,
  onChange,
  disabled,
  answer,
}: {
  items: string[];
  /** The items' places as shown now, first to last. */
  order: number[];
  onChange: (order: number[]) => void;
  disabled?: boolean;
  /** After marking: the right order. */
  answer?: Extract<QuizMasterKey, { kind: "order" }>;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = order.map((item) => `step-${item}`);
  const nameOf = (id: string | number) => items[Number(String(id).slice(5))] ?? "";
  const placeOf = (id: string | number) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      t("Picked up {step}, at {place} of {count}.", {
        step: nameOf(active.id),
        place: placeOf(active.id),
        count: ids.length,
      }),
    onDragOver: ({ active, over }) =>
      over
        ? t("{step} moved to {place} of {count}.", {
            step: nameOf(active.id),
            place: placeOf(over.id),
            count: ids.length,
          })
        : undefined,
    onDragEnd: ({ active, over }) =>
      t("{step} put at {place} of {count}.", {
        step: nameOf(active.id),
        place: placeOf(over?.id ?? active.id),
        count: ids.length,
      }),
    onDragCancel: ({ active }) =>
      t("{step} put back at {place}.", {
        step: nameOf(active.id),
        place: placeOf(active.id),
      }),
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onChange(
      arrayMove(order, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))),
    );
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable: t(
            "Press Space to pick up a step, the arrow keys to move it, and Space again to put it down. Escape puts it back.",
          ),
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ol className="sk-quiz-steps">
          {order.map((item, place) => (
            <Step
              key={item}
              item={item}
              text={items[item]!}
              place={place}
              disabled={disabled}
              right={answer ? answer.order[place] === item : undefined}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
