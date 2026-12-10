extends SceneTree

var actions:Array[String]=[]

func _initialize() -> void:
	run.call_deferred()

func settle() -> void:
	for i in 8:await process_frame

func touch(point:Vector2,pressed:bool) -> void:
	var event:=InputEventScreenTouch.new()
	event.index=0
	event.position=point
	event.pressed=pressed
	Input.parse_input_event(event)
	await settle()

func swipe(point:Vector2,distance:float) -> void:
	await touch(point,true)
	for i in range(1,13):
		var event:=InputEventScreenDrag.new()
		event.index=0
		event.position=point+Vector2(0,distance*i/12.)
		event.relative=Vector2(0,distance/12.)
		Input.parse_input_event(event)
		await process_frame
	await touch(point+Vector2(0,distance),false)

func visible_button(dossier:Control) -> Button:
	var bounds:Rect2=dossier.scroll.get_global_rect()
	for child in dossier.body.get_children():
		if child is Button and bounds.has_point(child.get_global_rect().get_center()):return child
	return null

func run() -> void:
	root.size=Vector2i(1152,648)
	var dossier=load("res://campaign_dossier.gd").new()
	root.add_child(dossier)
	if "--baseline" in OS.get_cmdline_user_args():dossier.set_process_input(false)
	dossier.position=Vector2(50,40)
	dossier.size=Vector2(700,550)
	dossier.activated.connect(func(id:String,_value:Variant):actions.append(id))
	var rows:Array=[]
	for i in 30:
		rows.append({"kind":"action","id":"officer-"+str(i),"label":"查看武将 "+str(i),"detail":"主将 · 五星 · 在营"})
	dossier.present({"view":"army","title":"编队","sections":[{"rows":rows}]})
	await settle()
	var button:Button=visible_button(dossier)
	await swipe(button.get_global_rect().get_center(),-180.)
	var advanced:int=dossier.scroll.scroll_vertical
	if advanced<100 or not actions.is_empty():
		printerr("Card swipe failed or activated an officer: ",advanced," ",actions)
		quit(1)
		return
	button=visible_button(dossier)
	if not button:
		printerr("No visible button after scrolling: ",dossier.scroll.get_global_rect()," ",advanced," first ",dossier.body.get_child(0).get_global_rect())
		quit(1)
		return
	await swipe(button.get_global_rect().get_center(),100.)
	if dossier.scroll.scroll_vertical>=advanced or not actions.is_empty():
		printerr("Reverse swipe failed or activated an officer")
		quit(1)
		return
	button=visible_button(dossier)
	var action_id:String=button.get_meta("action_id")
	for down in [true,false]:
		var event:=InputEventMouseButton.new()
		event.position=button.get_global_rect().get_center()
		event.button_index=MOUSE_BUTTON_LEFT
		event.pressed=down
		Input.parse_input_event(event)
		await settle()
	if actions!=[action_id]:
		printerr("A tap after scrolling did not activate exactly one officer: ",actions)
		quit(1)
		return
	for child in dossier.body.get_children():
		if child is Button and child.size.y>130:
			printerr("Two-line officer card expanded beyond its content: ",child.size.y)
			quit(1)
			return
	print("Card swipe, reverse swipe and subsequent tap passed without a stray action")
	quit()
