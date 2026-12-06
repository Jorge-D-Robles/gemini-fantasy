extends CharacterBody2D
## The player character with a 4-state movement/interaction state machine.

enum State { IDLE, WALK, INTERACT, DISABLED }

@export var speed: float = 96.0

var current_state: State = State.IDLE
var facing_direction: Vector2 = Vector2.DOWN

@onready var _sprite: AnimatedSprite2D = $AnimatedSprite2D


func _ready() -> void:
	add_to_group("player")
	_play_anim("idle")


func _physics_process(_delta: float) -> void:
	match current_state:
		State.IDLE, State.WALK:
			_handle_movement()
		State.INTERACT, State.DISABLED:
			velocity = Vector2.ZERO
			move_and_slide()


func _handle_movement() -> void:
	var direction := Vector2(
		Input.get_axis("ui_left", "ui_right"),
		Input.get_axis("ui_up", "ui_down"),
	)
	if direction.length() > 1.0:
		direction = direction.normalized()

	if direction != Vector2.ZERO:
		current_state = State.WALK
		facing_direction = direction
		velocity = direction * speed
		_play_anim("walk")
	else:
		current_state = State.IDLE
		velocity = Vector2.ZERO
		_play_anim("idle")

	move_and_slide()


func start_interaction() -> void:
	current_state = State.INTERACT
	velocity = Vector2.ZERO
	_play_anim("idle")


func end_interaction() -> void:
	if current_state == State.INTERACT:
		current_state = State.IDLE


func set_disabled(disabled: bool) -> void:
	if disabled:
		current_state = State.DISABLED
		velocity = Vector2.ZERO
		_play_anim("idle")
	elif current_state == State.DISABLED:
		current_state = State.IDLE


func _direction_to_string(direction: Vector2) -> String:
	if absf(direction.x) > absf(direction.y):
		return "right" if direction.x > 0.0 else "left"
	return "down" if direction.y >= 0.0 else "up"


func _play_anim(prefix: String) -> void:
	var anim_name := "%s_%s" % [prefix, _direction_to_string(facing_direction)]
	if _sprite and _sprite.sprite_frames and _sprite.sprite_frames.has_animation(anim_name):
		if _sprite.animation != anim_name:
			_sprite.play(anim_name)
