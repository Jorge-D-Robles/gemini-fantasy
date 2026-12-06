extends GPUParticles2D
class_name SpellBurst
## One-shot GPU particle burst tinted per AbilityData.Element.


static func color_for_element(element: AbilityData.Element) -> Color:
	match element:
		AbilityData.Element.FIRE:
			return Color(1.0, 0.45, 0.15)
		AbilityData.Element.ICE:
			return Color(0.35, 0.85, 1.0)
		AbilityData.Element.LIGHTNING:
			return Color(1.0, 0.9, 0.25)
		AbilityData.Element.HEAL:
			return Color(0.25, 0.95, 0.55)
		_:
			return Color(0.95, 0.95, 1.0)


func play(tint: Color = Color.WHITE) -> void:
	modulate = tint
	one_shot = true
	if not finished.is_connected(queue_free):
		finished.connect(queue_free)
	restart()
