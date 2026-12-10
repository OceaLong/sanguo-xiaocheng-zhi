extends Node

const World=preload("res://campaign_world.gd")
const HUD=preload("res://campaign_hud.gd")
var display:=HUD.new()
var map:=World.new()
var terrain
var link
var art:Node3D
var current:Dictionary={}
var on_map:=true
var poll_remaining:=0.0
var intro_tween:Tween
var intro_running:=false
var last_stage_key:=""
var load_error:=false
var load_wait:=0.0

func begin(surface,connection,fort) -> void:
	terrain=surface
	link=connection
	terrain.map_geometry.add_child(map)
	map.setup(terrain,fort)
	add_child(display)
	display.build()
	display.intent.connect(submit)
	display.camera_requested.connect(map.view_camera)
	map.site_selected.connect(func(id:int): submit("tile:"+str(id)))
	map.anchors_changed.connect(display.place_labels)
	get_viewport().size_changed.connect(display.update_safe_area)
	display.update_safe_area()
	if ResourceLoader.exists("res://campaign_stage.gd"):
		art=load("res://campaign_stage.gd").new()
		art.officer_marker.font=display.root.theme.default_font
		add_child(art)
		art.hide()

func _process(delta:float) -> void:
	delta=maxf(0.0,delta)
	link.advance_visual_clock(delta)
	poll_remaining-=delta
	if (current.is_empty() or load_error) and load_wait>=0.0:
		load_wait+=delta
	if poll_remaining<=0.0:
		poll_remaining=.10
		var f:Dictionary=link.poll()
		if not f.is_empty():
			present(f)
		elif (current.is_empty() or load_error) and load_wait>33.0:
			show_error("等待本机战役数据超时。")
	if not current.is_empty():
		if load_error:return
		var now:int=link.campaign_time()
		if on_map:map.update_scene(now)
		display.update_clock(now)

func present(f:Dictionary) -> void:
	if f.get("exitRequested",false):
		get_tree().quit()
		return
	var data=f.get("world")
	if f.has("error") or not data is Dictionary or data.get("tiles",[]).is_empty():
		show_error(str(f.get("error","战役地图数据不完整。")))
		return
	if load_error:
		load_error=false
		display.hide_error()
	var is_first:=current.is_empty()
	current=f
	var world:Dictionary=f.get("world",{})
	var stage_data:Dictionary=f.get("stage",{})
	on_map=f.get("view","")=="map" and not (f.get("mode","")=="preview" and stage_data.get("kind","") in ["battle","army","formation","preview"])
	if world.get("tiles",[]).size()>0:
		map.apply(world,str(f.get("mode","")) if on_map else "off-map")
	terrain.map_geometry.visible=on_map
	if art:
		art.visible=not on_map
		if not on_map:
			var key:=str(f.get("view",""))+"/"+str(f.get("mode",""))+"/"+JSON.stringify(stage_data)
			if key!=last_stage_key:
				art.present(f)
				last_stage_key=key
	if on_map:
		terrain.camera.make_current()
		last_stage_key=""
	display.present(f,on_map)
	if intro_running and (not on_map or f.get("mode")!="field"):
		end_intro()
	if is_first and f.get("introEligible",false) and on_map and f.get("mode")=="field" and not FileAccess.file_exists(_intro_marker()):
		begin_intro()

func show_error(message:String) -> void:
	if intro_running:end_intro()
	load_error=true
	load_wait=-1.0
	display.show_error(message)

func _intro_marker() -> String:
	return link.fixture+".intro-seen" if not link.fixture.is_empty() else "user://opening-seen"

func submit(id:String,value:Variant=null) -> void:
	if load_error:
		if id=="retry-runtime":
			link.retry_runtime()
			load_wait=0.0
			display.set_retry_pending()
		return
	if intro_running:
		end_intro()
		return
	link.submit(id,value)
	poll_remaining=0.0

func begin_intro() -> void:
	if map.positions.is_empty():return
	var file:=FileAccess.open(_intro_marker(),FileAccess.WRITE)
	if file:file.store_8(1)
	intro_running=true
	display.show_opening(end_intro)
	intro_tween=create_tween()
	intro_tween.tween_method(_opening_camera,0.0,1.0,3.1).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	intro_tween.tween_callback(end_intro)

func _opening_camera(t:float) -> void:
	terrain.focus=Vector3(-1,2.8,6).lerp(Vector3(4,3.8,-4),t)
	terrain.distance=lerpf(92,60,t)
	terrain.yaw=lerp_angle(deg_to_rad(44),deg_to_rad(24),t)
	terrain.pitch=lerp_angle(deg_to_rad(23),deg_to_rad(27),t)
	terrain.place_camera()

func end_intro() -> void:
	if not intro_running:return
	intro_running=false
	if intro_tween:intro_tween.kill()
	display.hide_opening()
	map.view_camera("home")

func go_back() -> void:
	if load_error:return
	if intro_running:end_intro()
	elif display.clean_mode:display.toggle_clean()
	else:submit("back")

func pick(position2d:Vector2) -> void:
	if load_error:return
	if intro_running:
		end_intro()
	elif on_map and not display.clean_mode:
		map.pick(position2d)
