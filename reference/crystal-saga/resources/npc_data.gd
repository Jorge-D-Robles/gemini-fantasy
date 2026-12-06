extends Resource
class_name NPCData
## Data definition for an overworld NPC.

@export var id: String = ""
@export var display_name: String = ""
@export var sprite: Texture2D
@export var sprite_frames: SpriteFrames
@export var facing_direction: Vector2 = Vector2.DOWN

@export_group("Dialogue")
@export var dialogue: Array[DialogueLine] = []
