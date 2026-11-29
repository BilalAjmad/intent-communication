import { z } from "zod";
import { ISODateTimeSchema, RevisionSchema, ObjectIdSchema, ScreenIdSchema } from "./primitives.js";
import { SceneValueSchema, BaseObjectSchema } from "./base-object.js";
import { CheckboxSchema, RadioSchema, SwitchSchema, LinkSchema, ListSchema, ModalSchema, IconSchema, DividerSchema } from "./object-types.js";
import { ComponentDefSchema } from "./components.js";
import { KeyframesSchema } from "./keyframes.js";

export const ScreenSchema = BaseObjectSchema.extend({
  type: z.literal("screen"),
  parentId: z.null(),
  props: z.object({
    title: z.string().max(200).default("Untitled"),
    width: z.number().int().positive().default(1280),
    height: z.number().int().positive().default(720),
    background: SceneValueSchema.optional(),
  }).passthrough(),
});

export const ContainerSchema = BaseObjectSchema.extend({
  type: z.literal("container"),
  props: z.object({
    layout: z.enum(["flex", "grid", "absolute"]).default("flex"),
    direction: z.enum(["row", "column"]).optional(),
    gap: z.number().default(0),
    padding: z.number().default(0),
    align: z.enum(["start", "center", "end", "stretch"]).optional(),
    justify: z.enum(["start", "center", "end", "space-between", "space-around"]).optional(),
  }).passthrough(),
});

export const TextSchema = BaseObjectSchema.extend({
  type: z.literal("text"),
  props: z.object({
    content: z.string().max(2000).default(""),
    fontSize: z.number().default(16),
    fontWeight: z.union([z.number(), z.enum(["normal", "bold", "medium", "light"])]).default("normal"),
    color: SceneValueSchema.optional(),
    lineHeight: z.number().default(1.5),
    textAlign: z.enum(["left", "center", "right", "justify"]).default("left"),
  }).passthrough(),
});

export const ImageSchema = BaseObjectSchema.extend({
  type: z.literal("image"),
  props: z.object({
    src: z.string().url(),
    alt: z.string().max(500).default(""),
    fit: z.enum(["cover", "contain", "fill", "scale-down", "none"]).default("cover"),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  }).passthrough(),
});

export const ButtonSchema = BaseObjectSchema.extend({
  type: z.literal("button"),
  props: z.object({
    label: z.string().max(200).default("Button"),
    variant: z.enum(["primary", "secondary", "outline", "ghost", "destructive"]).default("primary"),
    disabled: z.boolean().default(false),
    size: z.enum(["sm", "md", "lg"]).default("md"),
    onClick: z.string().max(1000).optional(),
  }).passthrough(),
});

export const InputSchema = BaseObjectSchema.extend({
  type: z.literal("input"),
  props: z.object({
    placeholder: z.string().max(500).default(""),
    value: z.string().max(2000).default(""),
    type: z.enum(["text", "email", "password", "number", "tel", "url"]).default("text"),
    disabled: z.boolean().default(false),
    required: z.boolean().default(false),
    onChange: z.string().max(1000).optional(),
  }).passthrough(),
});

export const SceneObjectSchema = z.union([
  ScreenSchema,
  ContainerSchema,
  TextSchema,
  ImageSchema,
  ButtonSchema,
  InputSchema,
  CheckboxSchema,
  RadioSchema,
  SwitchSchema,
  LinkSchema,
  ListSchema,
  ModalSchema,
  IconSchema,
  DividerSchema,
  BaseObjectSchema,
]);

export const SceneSchema = z.object({
  version: z.literal(1),
  revision: RevisionSchema,
  createdAt: ISODateTimeSchema,
  updatedAt: ISODateTimeSchema,
  screens: z.record(ScreenIdSchema, ScreenSchema),
  objects: z.record(ObjectIdSchema, SceneObjectSchema),
  components: z.array(ComponentDefSchema).max(200).default([]),
  screenOrder: z.array(ScreenIdSchema).max(1000).default([]),
  metadata: z.object({
    name: z.string().default("Untitled Project"),
    description: z.string().optional(),
    tags: z.array(z.string()).max(50).default([]),
    keyframes: KeyframesSchema.default({}),
  }).default({ name: "Untitled Project", tags: [], keyframes: {} }),
});

export type Scene = z.infer<typeof SceneSchema>;
export type SceneObject = z.infer<typeof SceneObjectSchema>;
export type Screen = z.infer<typeof ScreenSchema>;
