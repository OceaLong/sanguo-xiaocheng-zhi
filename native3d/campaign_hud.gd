extends CanvasLayer

signal intent(id:String,value:Variant)
signal camera_requested(action:String)
const Palette=preload("res://campaign_theme.gd")
const Dossier=preload("res://campaign_dossier.gd")
const Score=preload("res://campaign_score.gd")
const Thumbnail=preload("res://officer_thumbnail.gd")
const Minimap=preload("res://campaign_minimap.gd")
const STOCKS={"grain":"粮","wood":"木","iron":"铁","tickets":"令"}
const JOBS={"scout":"侦察","march":"出征","recruit":"征兵","siege":"攻城","defend":"迎击","patrol":"巡边","lure":"诱敌","blockade":"截粮"}
const OWNER_EDGE={"player":Color("#85bca3"),"enemy":Color("#ca8365"),"neutral":Color("#989879")}
var root:=Control.new()
var markers:=Control.new()
var pins:Dictionary={}
var tile_by_id:Dictionary={}
var dossier:=Dossier.new()
var score:=Score.new()
var resources:=Label.new()
var period:Button
var map_tools:=HBoxContainer.new()
var minimap:=Minimap.new()
var team_choices:=VBoxContainer.new()
var team_buttons:Array[Button]=[]
var banner:=PanelContainer.new()
var objective:=Palette.label("",18,Palette.TEXT)
var guide_button:Button
var dock:=PanelContainer.new()
var tape:=HBoxContainer.new()
var nav_buttons:Dictionary={}
var clean_btn:Button
var note:=PanelContainer.new()
var note_text:=Palette.label("",18,Palette.TEXT)
var notice_timer:=0
var frame:Dictionary={}
var snapshot:Dictionary={}
var previous_second:=-1
var clean_mode:=false
var free_map:=false
var on_map:=false
var nav_signature:=""
var last_notice:=""
var map_left:=HBoxContainer.new()
var upper:=PanelContainer.new()
var error_layer:ColorRect
var error_message:Label
var retry_button:Button

func _anchors(node:Control,left:float,top:float,right:float,bottom:float,l:int,t:int,r:int,b:int) -> void:
	root.add_child(node)
	node.set_anchor(SIDE_LEFT,left)
	node.set_anchor(SIDE_TOP,top)
	node.set_anchor(SIDE_RIGHT,right)
	node.set_anchor(SIDE_BOTTOM,bottom)
	node.offset_left=l
	node.offset_top=t
	node.offset_right=r
	node.offset_bottom=b

func _panel(node:PanelContainer,pad:int=10) -> void:
	node.add_theme_stylebox_override("panel",Palette.panel(pad,6))

func _spring(parent:Control) -> void:
	var spacer:=Control.new()
	spacer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	spacer.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	parent.add_child(spacer)

func _button(parent:Control,caption:String,id:String,active:=false) -> Button:
	var b:=Palette.button(caption,func(): intent.emit(id,null),active)
	b.set_meta("action_id",id)
	parent.add_child(b)
	return b

func build() -> void:
	add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter=Control.MOUSE_FILTER_IGNORE
	root.theme=Palette.make_theme()
	root.add_child(markers)
	markers.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	markers.mouse_filter=Control.MOUSE_FILTER_IGNORE
	_anchors(upper,0,0,1,0,12,8,-12,69)
	_panel(upper)
	var row:=HBoxContainer.new()
	row.add_theme_constant_override("separation",14)
	upper.add_child(row)
	var emblem:=TextureRect.new()
	emblem.texture=preload("res://art/gate-icon.svg")
	emblem.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	emblem.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
	emblem.custom_minimum_size.x=44
	row.add_child(emblem)
	row.add_child(Palette.label("三国小城志",24,Palette.GOLD))
	period=_button(row,"赛季","season")
	_spring(row)
	row.add_child(resources)
	resources.add_theme_font_size_override("font_size",19)
	_spring(row)
	row.add_child(map_tools)
	_button(map_tools,"全境","atlas")
	_button(map_tools,"军令簿","orders")
	_button(row,"指南","help")
	_anchors(team_choices,0,0,0,0,12,78,16,82)
	_anchors(minimap,1,0,1,0,-154,78,-12,181)
	minimap.pressed.connect(func(): intent.emit("atlas",null))
	_anchors(dossier,.49,0,1,1,0,78,-12,-79)
	_anchors(score,0,1,.49,1,12,-216,-12,-79)
	dossier.activated.connect(func(id:String,value): intent.emit(id,value))
	dossier.hide()
	_anchors(banner,0,1,0,1,12,-146,24,-81)
	_panel(banner)
	var guide_row:=HBoxContainer.new()
	guide_row.add_theme_constant_override("separation",10)
	banner.add_child(guide_row)
	objective.text="正在读取本地战役…"
	guide_row.add_child(objective)
	guide_button=_button(guide_row,"初阵指引","guide",true)
	guide_button.hide()
	_anchors(dock,0,1,1,1,12,-69,-12,-9)
	_panel(dock)
	dock.add_child(tape)
	tape.add_theme_constant_override("separation",6)
	tape.add_child(map_left)
	map_left.add_child(Palette.button("回营",func(): camera_requested.emit("home")))
	map_left.add_child(Palette.button("远景",func(): camera_requested.emit("overview")))
	clean_btn=Palette.button("净景",toggle_clean)
	tape.add_child(clean_btn)
	_spring(tape)
	_anchors(note,0,1,.48,1,12,-236,-12,-182)
	_panel(note)
	note.mouse_filter=Control.MOUSE_FILTER_IGNORE
	note_text.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	note_text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	note.add_child(note_text)
	note.hide()

func update_safe_area() -> void:
	if OS.get_name()!="Android" or not is_instance_valid(root):return
	var window_size:=DisplayServer.window_get_size()
	var area:=DisplayServer.get_display_safe_area()
	if window_size.x<=0 or area.size.x<=0 or area.size.x>window_size.x or area.size.y>window_size.y:return
	var scale2:=get_viewport().get_visible_rect().size/Vector2(window_size)
	root.offset_left=area.position.x*scale2.x
	root.offset_right=-maxi(0,window_size.x-area.end.x)*scale2.x
	root.offset_top=area.position.y*scale2.y
	root.offset_bottom=-maxi(0,window_size.y-area.end.y)*scale2.y

func _sync_pins() -> void:
	if snapshot.get("tiles",[]).size()!=pins.size():
		Palette.clear(markers)
		pins.clear()
	for tile in snapshot.get("tiles",[]):
		var id:=int(tile.id)
		tile_by_id[id]=tile
		var b:Button=pins.get(id)
		if not b:
			b=_button(markers,str(tile.name),"tile:"+str(id))
			b.custom_minimum_size=Vector2(68,44)
			b.add_theme_font_size_override("font_size",17)
			pins[id]=b
		var selected:=not free_map and id==int(snapshot.selected)
		var edge:Color=Palette.GOLD if selected else OWNER_EDGE.get(tile.owner,Palette.RULE)
		if b.get_meta("edge",Color.TRANSPARENT)!=edge:
			b.set_meta("edge",edge)
			b.add_theme_stylebox_override("normal",Palette.box(Color("#34443be8") if not selected else Palette.SELECTED,edge,7,2))

func _sync_nav(nav:Array) -> void:
	var sig:=JSON.stringify(nav)
	if nav_signature==sig:return
	nav_signature=sig
	for b in nav_buttons.values():
		tape.remove_child(b)
		b.queue_free()
	nav_buttons.clear()
	for item in nav:
		var id:=str(item.id)
		var b:=_button(tape,str(item.label),id,bool(item.get("active",false)))
		b.custom_minimum_size.x=75
		nav_buttons[id]=b

func _sync_teams() -> void:
	var armies:Array=snapshot.get("armies",[])
	if armies.size()!=team_buttons.size():
		Palette.clear(team_choices)
		team_buttons.clear()
		for i in armies.size():
			var b:=_button(team_choices,str(armies[i].name),"team:"+str(i))
			b.add_theme_font_size_override("font_size",17)
			b.add_theme_constant_override("icon_max_width",38)
			team_buttons.append(b)
	for i in team_buttons.size():
		Palette.skin(team_buttons[i],i==int(snapshot.team))
		var people:Array=armies[i].get("officers",[])
		team_buttons[i].icon=Thumbnail.for_id(str(people[0].get("id",""))) if not people.is_empty() else null

func present(new_frame:Dictionary,terrain_visible:bool) -> void:
	var changed_page:bool=new_frame.get("view")!=frame.get("view") or new_frame.get("mode")!=frame.get("mode")
	frame=new_frame
	snapshot=frame.get("world",{})
	on_map=terrain_visible
	free_map=on_map and frame.get("mode","")=="field"
	if changed_page:
		clean_mode=false
	if not snapshot.is_empty():
		_sync_pins()
		_sync_teams()
		minimap.present(snapshot)
		period.text="%s  ·  第 %d 日" % [str(snapshot.get("season",{}).get("title","")),int(snapshot.get("day",1))]
	_sync_nav(frame.get("nav",[]))
	var wide_table:bool=frame.get("view")=="report" and frame.get("mode")=="stats"
	dossier.anchor_left=.22 if wide_table else .49
	if not free_map:
		dossier.present(frame)
	var msg:=str(frame.get("notice",""))
	if msg!=last_notice:
		if not msg.is_empty():
			note_text.text=msg
			notice_timer=Time.get_ticks_msec()+3400
		else:
			notice_timer=0
		last_notice=msg
	previous_second=-1
	_visibility()
	update_clock(int(snapshot.get("now",0)))

func _visibility() -> void:
	upper.visible=not clean_mode
	markers.visible=on_map and not clean_mode and frame.get("mode") in ["field","tile","overview"]
	team_choices.visible=free_map and not clean_mode
	minimap.visible=free_map and not clean_mode
	dossier.visible=not free_map and not clean_mode
	banner.visible=free_map and not clean_mode
	map_left.visible=on_map and not clean_mode
	map_tools.visible=on_map
	period.disabled=not on_map or frame.get("mode")=="dialog"
	for b in nav_buttons.values():b.visible=not clean_mode
	clean_btn.text="恢复界面" if clean_mode else "净景"
	var single_button:=clean_mode or (not on_map and nav_buttons.is_empty())
	dock.anchor_right=0.0 if single_button else 1.0
	dock.offset_right=140 if single_button else -12
	var battle=frame.get("stage",{}).get("battle")
	if not clean_mode and frame.get("view")=="report" and frame.get("mode") not in ["stats","dialog"] and battle is Dictionary:
		score.present(battle,frame.get("mode") in ["playback","replay"],frame.stage.get("officers",[]))
	else:score.hide()
	note.offset_top=-277 if score.visible else -236
	note.offset_bottom=-223 if score.visible else -182
	if clean_mode:note.hide()

func toggle_clean() -> void:
	clean_mode=not clean_mode
	_visibility()
	if clean_mode:
		dossier.hide()

func update_clock(now:int) -> void:
	note.visible=not clean_mode and notice_timer>Time.get_ticks_msec()
	if snapshot.is_empty() or previous_second==now/1000:return
	previous_second=now/1000
	if minimap.visible:minimap.update_time(now)
	if dossier.visible:dossier.update_countdowns(now)
	var parts:=PackedStringArray()
	for k in STOCKS:
		var n:=float(snapshot.get("resources",{}).get(k,0))
		if k!="tickets":
			n=minf(float(snapshot.get("storage",{}).get(k,n)),n+maxi(0,now-int(snapshot.get("now",now)))*float(snapshot.get("rates",{}).get(k,0))/3600000.0)
		parts.append("%s %d" % [STOCKS[k],int(n)])
	resources.text="　".join(parts)
	for i in team_buttons.size():
		var army:Dictionary=snapshot.armies[i]
		var task=army.get("busy")
		var state:="%d 兵" % int(army.troops)
		if task is Dictionary:state="%s %s" % [JOBS.get(task.type,"在途"),Palette.remaining(int(task.at),now)]
		team_buttons[i].text="%s　%s" % [army.name,state]
	var guide=snapshot.get("guide")
	if guide is Dictionary:
		objective.text="初阵 %d/3　%s " % [int(guide.step),guide.title]
		if guide.has("at"):objective.text+=Palette.remaining(int(guide.at),now)
		guide_button.text=str(guide.get("button",""))
		guide_button.visible=not guide_button.text.is_empty()
	else:
		guide_button.hide()
		var threat=snapshot.get("invasion")
		if threat is Dictionary and tile_by_id.has(int(threat.tile)):
			objective.text="敌军动向　%s　%s" % [tile_by_id[int(threat.tile)].name,Palette.remaining(int(threat.at),now)]
		else:objective.text=str(snapshot.get("season",{}).get("currentObjective",""))

func place_labels(camera:Camera3D,anchors:Dictionary) -> void:
	if not markers.visible or not on_map or not root.is_inside_tree():return
	var priority:Array=[]
	var guide=snapshot.get("guide")
	if guide is Dictionary and guide.has("tile"):priority.append(int(guide.tile))
	for id in [int(snapshot.selected),int(snapshot.home),int(snapshot.enemyHome)]:
		if not priority.has(id):priority.append(id)
	for id in anchors:
		if tile_by_id[id].kind=="city" and not priority.has(id):priority.append(id)
	for id in anchors:
		if not priority.has(id):priority.append(id)
	var occupied:Array[Rect2]=[]
	if minimap.visible:occupied.append(minimap.get_rect())
	if team_choices.visible:occupied.append(team_choices.get_rect())
	if banner.visible:occupied.append(banner.get_rect())
	if dossier.visible:occupied.append(dossier.get_rect())
	var visible_area:=Rect2(5,76,root.size.x-10,root.size.y-153)
	for id in priority:
		if not pins.has(id) or not anchors.has(id):continue
		var pin:Button=pins[id]
		var pos:Vector3=anchors[id]
		if camera.is_position_behind(pos):
			pin.hide()
			continue
		var point:=camera.unproject_position(pos)-root.position
		var bounds:=Rect2(point-pin.size*.5,pin.size)
		var show_here:=visible_area.encloses(bounds)
		if show_here:
			for taken in occupied:
				if taken.intersects(bounds.grow(4)):
					show_here=false
					break
		pin.visible=show_here
		if show_here:
			pin.position=bounds.position
			occupied.append(bounds)

func show_error(message:String) -> void:
	root.hide()
	if not error_layer:
		error_layer=ColorRect.new()
		error_layer.color=Color("#0e191db8")
		add_child(error_layer)
		error_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		error_layer.theme=root.theme
		var panel:=PanelContainer.new()
		error_layer.add_child(panel)
		panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
		panel.offset_left=-235
		panel.offset_right=235
		panel.offset_top=-98
		panel.offset_bottom=98
		_panel(panel,20)
		var column:=VBoxContainer.new()
		column.add_theme_constant_override("separation",12)
		panel.add_child(column)
		column.add_child(Palette.label("战役读取失败",26,Palette.GOLD))
		error_message=Palette.label("",19)
		error_message.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		column.add_child(error_message)
		retry_button=_button(column,"重试读取","retry-runtime",true)
	error_message.text=message
	retry_button.disabled=false
	retry_button.text="重试读取"
	error_layer.show()

func set_retry_pending() -> void:
	retry_button.text="正在读取…"
	retry_button.disabled=true

func hide_error() -> void:
	if error_layer:error_layer.hide()
	root.show()

var opening:Control

func show_opening(skip:Callable) -> void:
	root.hide()
	opening=Control.new()
	add_child(opening)
	opening.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	opening.theme=root.theme
	opening.gui_input.connect(func(e):
		if (e is InputEventMouseButton and e.pressed) or (e is InputEventScreenTouch and e.pressed):skip.call())
	var plaque:=PanelContainer.new()
	opening.add_child(plaque)
	plaque.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	plaque.offset_left=34;plaque.offset_right=272
	plaque.offset_top=-106;plaque.offset_bottom=-34
	plaque.mouse_filter=Control.MOUSE_FILTER_IGNORE
	plaque.add_theme_stylebox_override("panel",Palette.box(Palette.INK,Palette.EDGE,18,8))
	var col:=VBoxContainer.new()
	col.mouse_filter=Control.MOUSE_FILTER_IGNORE
	plaque.add_child(col)
	col.add_child(Palette.label("三国小城志",32,Palette.GOLD))
	col.add_child(Palette.label("栖鹭府",18,Palette.SECONDARY))
	var b:=Palette.button("跳过",skip)
	opening.add_child(b)
	b.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	b.offset_left=-126;b.offset_right=-34;b.offset_top=-86;b.offset_bottom=-34

func hide_opening() -> void:
	if is_instance_valid(opening):
		opening.hide()
		opening.queue_free()
	root.show()
