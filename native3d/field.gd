extends Node3D

var land := preload("res://landscape.gd").new()
var army := preload("res://forces.gd").new()
var march := preload("res://march.gd").new()
const TrialHUD = preload("res://hud.gd")
const CampaignClient = preload("res://campaign_client.gd")
var map_geometry:=Node3D.new()
var hud:TrialHUD
var link := preload("res://campaign_link.gd").new()
var campaign:CampaignClient
var camera := Camera3D.new()
var focus := Vector3(-4.0,2,-2)
var distance := 52.0
var yaw := deg_to_rad(29)
var pitch := deg_to_rad(24)
var touches := {}
var elapsed := 0.0
var mouse_drag := false
var last_phase := ""
var pointer_start := Vector2.ZERO
var can_select := false
var app_foreground := true
var near_view := false
var following := false

func _ready() -> void:
	var integrated:=link.enabled()
	add_child(map_geometry)
	var adapter := RenderingServer.get_video_adapter_name().to_lower()
	var software := "swiftshader" in adapter or "llvmpipe" in adapter or "software rasterizer" in adapter
	if software:
		get_viewport().scaling_3d_scale=0.55
		get_viewport().msaa_3d=Viewport.MSAA_DISABLED
		RenderingServer.directional_shadow_atlas_set_size(1024,false)
	print("Field graphics | ", adapter, " | 3D scale ",get_viewport().scaling_3d_scale," | MSAA ",get_viewport().msaa_3d)
	_setup_light(software)
	map_geometry.add_child(land)
	land.campaign_extent=integrated
	land.build()
	var architecture := preload("res://village.gd").new()
	map_geometry.add_child(architecture)
	architecture.build(land)
	var ferry := preload("res://rivercraft.gd").new()
	map_geometry.add_child(ferry)
	ferry.build()
	map_geometry.add_child(army)
	if integrated:
		army.build([true,true,false])
	else:
		army.build()
	camera.fov = 42
	camera.near = 0.18
	camera.far = 330
	add_child(camera)
	camera.current = true
	place_camera()
	if integrated:
		campaign=CampaignClient.new()
		add_child(campaign)
		campaign.begin(self,link,architecture)
		return
	hud=TrialHUD.new()
	march.load_orders()
	add_child(hud)
	hud.build()
	hud.command.connect(command)
	_update_scene(true)

func _setup_light(software:bool) -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	var sky := Sky.new()
	var atmosphere := ProceduralSkyMaterial.new()
	atmosphere.sky_top_color=Color("#6594ac")
	atmosphere.sky_horizon_color=Color("#b8c9d2")
	atmosphere.ground_horizon_color=Color("#a4afa6")
	atmosphere.ground_bottom_color=Color("#797d67")
	atmosphere.sun_angle_max=3
	sky.sky_material=atmosphere
	environment.background_mode=Environment.BG_SKY
	environment.sky=sky
	environment.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color=Color("#abb8c2")
	environment.reflected_light_source=Environment.REFLECTION_SOURCE_DISABLED
	environment.ambient_light_energy=.28
	environment.tonemap_mode=Environment.TONE_MAPPER_FILMIC
	environment.tonemap_white=5.0
	environment.tonemap_exposure=1.03
	environment.fog_enabled=true
	environment.fog_density=.0021
	environment.fog_sun_scatter=0.0
	environment.fog_light_color=Color("#b7c7cd")
	environment.fog_sky_affect=.13
	world.environment=environment
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.light_color=Color("#ffebce")
	sun.light_energy=1.08
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=100
	sun.shadow_bias=.022
	sun.shadow_normal_bias=.72
	if software:
		sun.directional_shadow_mode=DirectionalLight3D.SHADOW_ORTHOGONAL
		sun.directional_shadow_max_distance=63
	else:
		sun.directional_shadow_blend_splits=true
	map_geometry.add_child(sun)
	sun.position=Vector3(-44,51,24)
	sun.look_at(Vector3.ZERO,Vector3.UP)

func place_camera() -> void:
	var offset := Vector3(sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch))
	camera.position=focus+offset*distance
	camera.look_at(focus,Vector3.UP)
	if hud and hud.is_inside_tree():
		hud.camera_state(near_view)

func command(action:String) -> void:
	if action in ["wide","gate","orbit"]:
		following=false
	match action:
		"wide":
			focus=Vector3(-4,2,-2)
			distance=52
			yaw=deg_to_rad(29)
			pitch=deg_to_rad(24)
			near_view=false
		"gate":
			focus=Vector3(-5,4.0,5.4)
			distance=17
			yaw=deg_to_rad(18)
			pitch=deg_to_rad(16)
			near_view=true
		"orbit": yaw+=deg_to_rad(38)
		"start":
			march.start()
			following=true
		"report": hud.show_report(march)
		"book": hud.show_archive(march)
		"again":
			hud.close_report()
			march.reset_trial()
			command("wide")
		"guide":
			march.guide_hidden = not march.guide_hidden
			march.save_orders()
	place_camera()
	_update_scene(true)

func _pan(delta:Vector2) -> void:
	if campaign:
		campaign.map.following=-1
	following=false
	var slide := Vector3(cos(yaw),0,-sin(yaw)) * -delta.x
	slide += Vector3(sin(yaw),0,cos(yaw)) * -delta.y
	focus += slide * distance / maxf(300.0,get_viewport().get_visible_rect().size.y) * .9
	focus.x=clampf(focus.x,-30,99 if campaign else 39)
	focus.z=clampf(focus.z,-59 if campaign else -24,58 if campaign else 28)
	place_camera()

func _pick_place(position2d:Vector2) -> void:
	if campaign:
		campaign.pick(position2d)
		return
	var direction := camera.project_ray_normal(position2d)
	if absf(direction.y)<0.001:
		return
	var origin := camera.project_ray_origin(position2d)
	var distance_to_ground := (2.0-origin.y)/direction.y
	if distance_to_ground<0:
		return
	var hit := origin+direction*distance_to_ground
	if Rect2(-22,-19,34,28).has_point(Vector2(hit.x,hit.z)):
		hud.select_site("栖鹭府")
	elif Rect2(19,-6,14,15).has_point(Vector2(hit.x,hit.z)):
		hud.select_site("麦汀")
	else:
		hud.select_site("")

func _unhandled_input(event: InputEvent) -> void:
	if campaign and event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_ESCAPE:
		campaign.go_back()
		get_viewport().set_input_as_handled()
		return
	if campaign and (not campaign.on_map or campaign.intro_running or campaign.load_error):
		return
	if not hud and not campaign:
		return
	if hud and hud.report_open():
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index]=event.position
			pointer_start=event.position
			can_select=touches.size()==1
		else:
			if can_select and pointer_start.distance_to(event.position)<9 and ((campaign and not campaign.display.clean_mode) or (hud and hud.landmark_layer.visible)):
				_pick_place(event.position)
			can_select=false
			touches.erase(event.index)
	elif event is InputEventScreenDrag and touches.has(event.index):
		if pointer_start.distance_to(event.position)>9:
			can_select=false
		var before: Vector2=touches[event.index]
		touches[event.index]=event.position
		if touches.size()==1:
			_pan(event.position-before)
		elif touches.size()==2:
			var ids := touches.keys()
			var other: Vector2=touches[ids[1] if ids[0]==event.index else ids[0]]
			var a := before-other
			var b: Vector2=event.position-other
			if a.length()>12 and b.length()>12:
				following=false
				distance=clampf(distance*a.length()/b.length(),10,135 if campaign else 83)
				yaw-=a.angle_to(b)
				place_camera()
	elif event is InputEventMouseButton and event.device!=InputEvent.DEVICE_ID_EMULATION:
		if event.button_index==MOUSE_BUTTON_LEFT:
			mouse_drag=event.pressed
			if event.pressed:
				pointer_start=event.position
				can_select=true
			elif can_select and pointer_start.distance_to(event.position)<9 and ((campaign and not campaign.display.clean_mode) or (hud and hud.landmark_layer.visible)):
				_pick_place(event.position)
				can_select=false
		if event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
			distance=clampf(distance*(.88 if event.button_index==MOUSE_BUTTON_WHEEL_UP else 1.12),10,135 if campaign else 83)
			place_camera()
	elif event is InputEventMouseMotion and mouse_drag and (event.button_mask & MOUSE_BUTTON_MASK_LEFT) and event.device!=InputEvent.DEVICE_ID_EMULATION:
		_pan(event.relative)

func _input(event:InputEvent) -> void:
	# Releases may occur on a HUD control after the drag started on the terrain.
	if event is InputEventScreenTouch and not event.pressed:
		touches.erase(event.index)
	if event is InputEventMouseButton and not event.pressed and event.button_index==MOUSE_BUTTON_LEFT:
		mouse_drag=false

func _process(delta:float) -> void:
	elapsed+=delta
	_update_scene(false)

func _update_scene(force:bool) -> void:
	if campaign:
		return
	if army.groups.is_empty():
		return
	var settled := march.advance()
	var phase := march.phase()
	var t := march.progress()
	if phase=="marching":
		# Interpolate between the persisted whole-second campaign clock readings.
		t=clampf((Time.get_unix_time_from_system()-march.issued)/march.ROAD_SECONDS,0,1)
	var fighting := phase=="engaged"
	var pos := land.route(t)
	if following:
		var target := pos+Vector3(1.2,1.0,-1.5)
		focus=focus.lerp(target,1.0-exp(-3*get_process_delta_time()))
		distance=lerpf(distance,20.5,1.0-exp(-1.3*get_process_delta_time()))
		pitch=lerpf(pitch,deg_to_rad(22),1.0-exp(-2*get_process_delta_time()))
		place_camera()
		if settled:following=false
	var jiggle := (sin(elapsed*13)*.038 if phase=="marching" or fighting else 0.0)
	if fighting:pos.x+=.43+.40*sin(elapsed*7)
	army.groups[0].position=pos+Vector3(0,jiggle,0)
	army.groups[1].position=land.route(1)+Vector3(2.4-(.25+.22*sin(elapsed*7.4) if fighting else 0.0),0,0)
	army.groups[1].visible=phase!="reported" or march.report.get("guards",0)>0
	if force or settled or phase!=last_phase or Engine.get_process_frames()%8==0:
		hud.update_march(march)
		for site in ["栖鹭府","麦汀"]:
			var anchor := Vector3(-4,9,-4) if site=="栖鹭府" else Vector3(26,6,2)
			hud.place_landmark(site,camera.unproject_position(anchor),not camera.is_position_behind(anchor))
		if march.pending_result and app_foreground and not hud.report_open():
			hud.show_report(march)
	last_phase=phase

func _notification(what:int) -> void:
	if what==NOTIFICATION_APPLICATION_PAUSED and is_node_ready():
		app_foreground=false
		if hud:
			march.save_orders()
	if what==NOTIFICATION_APPLICATION_RESUMED and is_node_ready():
		app_foreground=true
		_update_scene(true)
	if what==NOTIFICATION_WM_GO_BACK_REQUEST and is_node_ready():
		if campaign:
			campaign.go_back()
		elif hud and hud.report_open():
			hud.report_back()
		elif hud and hud.field_note.visible:
			hud.select_site("")
		else:
			get_tree().quit()
