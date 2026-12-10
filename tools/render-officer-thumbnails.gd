extends SceneTree

# Run with the regular Godot renderer. Input is the native officer catalogue
# (id, name, faction, unit, role, rarity). Capture the same models and materials
# used by the live gallery, without loading a second 3D scene on the phone.
const Stage=preload("res://campaign_stage.gd")
const Faces=preload("res://campaign_face_index.gd")
const CELL:=144
const COLUMNS:=10

func _initialize() -> void:
	render.call_deferred()

func render() -> void:
	var args:=OS.get_cmdline_user_args()
	if args.size()!=2:
		printerr("Expected catalogue JSON path and output WebP path")
		quit(1)
		return
	var people=JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	if not people is Array or people.size()!=Faces.FACES.size()+1:
		printerr("Incomplete officer catalogue")
		quit(1)
		return
	var viewport:=SubViewport.new()
	viewport.size=Vector2i(288,288)
	viewport.own_world_3d=true
	viewport.msaa_3d=Viewport.MSAA_4X
	viewport.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var stage:=Stage.new()
	viewport.add_child(stage)
	stage.set_process(false)
	var sheet:=Image.create_empty(CELL*COLUMNS,CELL*ceili(people.size()/float(COLUMNS)),false,Image.FORMAT_RGB8)
	var seen:Dictionary={}
	for officer in people:
		var id:=str(officer.id)
		if seen.has(id) or (id!="shendu" and not Faces.FACES.has(id)):
			printerr("Invalid catalogue entry ",id)
			quit(1)
			return
		seen[id]=true
		var slot:=Faces.FACES.size() if id=="shendu" else int(Faces.FACES[id][0])
		stage.present({"view":"army","mode":"portrait","stage":{"kind":"officer","mode":"portrait","officers":[officer],"focusId":id,"zoomed":true}})
		for item in stage.set_root.get_children():
			if item is MeshInstance3D:
				item.hide()
		stage.camera.environment.background_mode=Environment.BG_COLOR
		stage.camera.environment.background_color=Color("#343d42")
		stage.camera.fov=27.0
		stage.camera.position=Vector3(-.33,1.63,1.42)
		stage.camera.look_at(stage.to_global(Vector3(0,1.53,0)),Vector3.UP)
		await RenderingServer.frame_post_draw
		var portrait:=viewport.get_texture().get_image()
		portrait.resize(CELL,CELL,Image.INTERPOLATE_LANCZOS)
		portrait.convert(Image.FORMAT_RGB8)
		sheet.blit_rect(portrait,Rect2i(0,0,CELL,CELL),Vector2i(slot%COLUMNS,slot/COLUMNS)*CELL)
	var err:=sheet.save_webp(args[1],true,.94)
	print("Rendered ",seen.size()," officer thumbnails to ",args[1])
	quit(0 if err==OK else 1)
