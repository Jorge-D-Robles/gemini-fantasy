extends BattleState
## Executes physical attacks, elemental spells, defend, items, and enemy AI turns with VFX.

const SFX_ATTACK := preload("res://audio/sfx/attack_hit.wav")
const SpellBurstScene := preload("res://vfx/spell_burst.tscn")


func enter(context: Dictionary = {}) -> void:
	var battler: BattlerData = context.get("battler")
	var action: String = context.get("action", "attack")
	var target: BattlerData = context.get("target")
	var item: ItemData = context.get("item") as ItemData
	var ability: AbilityData = context.get("ability") as AbilityData

	match action:
		"attack":
			await _execute_attack(battler, target)
		"magic":
			await _execute_magic(battler, target, ability)
		"defend":
			_execute_defend(battler)
		"item":
			_execute_item(battler, target, item)
		"enemy_turn":
			await _execute_enemy_turn(battler)

	await get_tree().create_timer(0.3).timeout
	if not is_inside_tree():
		return
	battle_manager.transition_to_state("CheckResult")


func _execute_attack(attacker: BattlerData, target: BattlerData) -> void:
	if not target or not target.is_alive():
		var fallback_pool := (
			battle_manager.get_alive_enemies()
			if attacker.is_player_controlled
			else battle_manager.get_alive_party()
		)
		if fallback_pool.is_empty():
			return
		target = fallback_pool[0]

	var damage: int = BattlerData.calculate_damage(attacker, target)

	await _play_attack_animation(attacker)
	if not is_inside_tree():
		return
	var actual := target.take_damage(damage)
	MusicManager.play_sfx(SFX_ATTACK)
	_spawn_damage_number(target, actual)
	await _play_hit_and_defeat_vfx(target, AbilityData.Element.NONE)
	if not is_inside_tree():
		return
	battle_manager.action_executed.emit(attacker, target, actual)


func _execute_magic(caster: BattlerData, target: BattlerData, ability: AbilityData) -> void:
	if not ability or not caster:
		return
	if caster.current_mp < ability.mp_cost:
		return

	caster.current_mp = maxi(0, caster.current_mp - ability.mp_cost)

	if ability.target_scope == AbilityData.TargetScope.SELF:
		target = caster
	elif not target or not target.is_alive():
		var pool: Array[BattlerData] = (
			battle_manager.get_alive_enemies()
			if ability.target_scope == AbilityData.TargetScope.SINGLE_ENEMY
			else battle_manager.get_alive_party()
		)
		if pool.is_empty():
			return
		target = pool[0]

	await _play_attack_animation(caster)
	if not is_inside_tree():
		return

	if ability.element == AbilityData.Element.HEAL:
		if ability.power > 0:
			var heal_amount: int = BattlerData.calculate_heal(caster, ability)
			var healed: int = target.heal(heal_amount)
			_spawn_damage_number(target, healed, true)
			print("%s casts %s! %s recovered %d HP!" % [
				caster.character_data.display_name,
				ability.display_name,
				target.character_data.display_name,
				healed,
			])
		_spawn_spell_burst(target, AbilityData.Element.HEAL)
	elif ability.power > 0:
		var mult: float = BattlerData.get_element_multiplier(target, ability.element)
		var damage: int = BattlerData.calculate_magic_damage(caster, target, ability)
		var actual: int = target.take_damage(damage)
		_spawn_damage_number(target, actual)
		var tag: String = ""
		if mult > 1.0:
			tag = " (Weakness 2.0x!)"
		elif mult < 1.0:
			tag = " (Resisted 0.5x)"
		print("%s casts %s on %s for %d damage!%s" % [
			caster.character_data.display_name,
			ability.display_name,
			target.character_data.display_name,
			actual,
			tag,
		])
		await _play_hit_and_defeat_vfx(target, ability.element)
		if not is_inside_tree():
			return
		battle_manager.action_executed.emit(caster, target, actual)

	if ability.status_to_apply and target.is_alive() and randf() <= ability.status_chance:
		var applied := target.apply_status(ability.status_to_apply)
		var verb := "is afflicted with" if applied else "has duration refreshed for"
		print("%s %s %s!" % [
			target.character_data.display_name,
			verb,
			ability.status_to_apply.display_name,
		])


func _execute_defend(battler: BattlerData) -> void:
	battler.defense_boost = maxi(2, battler.current_defense)
	print("%s takes a defensive stance!" % battler.character_data.display_name)


func _execute_item(user: BattlerData, target: BattlerData, item: ItemData) -> void:
	if not item or not target:
		return
	if not InventoryManager.remove_item(item, 1):
		return
	if item.hp_restore > 0:
		var healed: int = target.heal(item.hp_restore)
		_spawn_damage_number(target, healed, true)
		_spawn_spell_burst(target, AbilityData.Element.HEAL)
		print("%s uses %s! Restored %d HP." % [user.character_data.display_name, item.display_name, healed])
	if item.mp_restore > 0:
		var restored: int = target.restore_mp(item.mp_restore)
		print("%s uses %s! Restored %d MP." % [user.character_data.display_name, item.display_name, restored])


func _execute_enemy_turn(enemy: BattlerData) -> void:
	var alive_party := battle_manager.get_alive_party()
	var alive_enemies := battle_manager.get_alive_enemies()
	var cmd := AIController.choose_enemy_action(enemy, enemy.enemy_data, alive_party, alive_enemies)
	if cmd.action == "defend":
		_execute_defend(enemy)
	else:
		await _execute_attack(enemy, cmd.target)


func _find_battler_sprite(battler: BattlerData) -> Node2D:
	for node in get_tree().get_nodes_in_group("battler_sprites"):
		if "battler_data" in node and node.battler_data == battler:
			return node as Node2D
	return null


func _play_attack_animation(attacker: BattlerData) -> void:
	var sprite_node := _find_battler_sprite(attacker)
	if not sprite_node:
		return
	var offset_x: float = -18.0 if attacker.is_player_controlled else 18.0
	var start_pos: Vector2 = sprite_node.position
	var tween := create_tween()
	tween.tween_property(sprite_node, "position", start_pos + Vector2(offset_x, 0.0), 0.1)
	tween.tween_property(sprite_node, "position", start_pos, 0.1)
	await tween.finished


func _spawn_damage_number(target: BattlerData, amount: int, is_heal: bool = false) -> void:
	var sprite_node := _find_battler_sprite(target)
	if not sprite_node:
		return
	var label := Label.new()
	label.text = ("+" if is_heal else "-") + str(amount)
	label.modulate = Color(0.3, 1.0, 0.5) if is_heal else Color(1.0, 0.9, 0.25)
	label.global_position = sprite_node.global_position + Vector2(-12.0, -32.0)
	battle_manager.add_child(label)
	var tween := label.create_tween()
	tween.set_parallel(true)
	tween.tween_property(label, "position:y", label.position.y - 24.0, 0.6)
	tween.tween_property(label, "modulate:a", 0.0, 0.6)
	tween.chain().tween_callback(label.queue_free)


func _spawn_spell_burst(target: BattlerData, element: AbilityData.Element) -> void:
	var sprite_node := _find_battler_sprite(target)
	if not sprite_node:
		return
	var burst := SpellBurstScene.instantiate() as SpellBurst
	burst.position = sprite_node.global_position
	battle_manager.add_child(burst)
	burst.play(SpellBurst.color_for_element(element))


func _play_hit_and_defeat_vfx(target: BattlerData, element: AbilityData.Element) -> void:
	var sprite_node := _find_battler_sprite(target)
	if not sprite_node:
		return
	if element != AbilityData.Element.HEAL:
		sprite_node.play_hit_flash()
	_spawn_spell_burst(target, element)
	if not target.is_alive():
		await sprite_node.play_defeat_dissolve()
