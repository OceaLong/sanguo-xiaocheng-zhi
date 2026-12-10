extends ColorRect

signal dismissed
signal exercise
const JADE := Color("#8bdbbf")
const COPPER := Color("#efa68d")
const GOLD := Color("#f3d39a")
const PAPER := Color("#f3eee0")
const MUTED := Color("#bdc3b8")
const PANEL := Color("#203132")
var stack := VBoxContainer.new()
var current: Dictionary = {}
var records: Array = []
var active_id := -1
var page := ""
var from_book := false
var textures := {}

func _ready() -> void:
	color = Color("#172629")
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(stack)
	stack.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	stack.offset_left=32
	stack.offset_right=-32
	stack.offset_top=18
	stack.offset_bottom=-16
	stack.add_theme_constant_override("separation",10)

func _sheet(fill:Color, edge:Color, margin:int) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.border_color = edge
	box.set_border_width_all(1)
	box.content_margin_left=margin
	box.content_margin_right=margin
	box.content_margin_top=margin
	box.content_margin_bottom=margin
	return box

func _gap(parent:Control) -> void:
	var blank := Control.new()
	blank.mouse_filter=Control.MOUSE_FILTER_IGNORE
	blank.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	parent.add_child(blank)

func _line(parent:Control, text:String, font_size:int=18, tint:Color=PAPER) -> Label:
	var label := Label.new()
	label.text=text
	label.add_theme_font_size_override("font_size",font_size)
	label.add_theme_color_override("font_color",tint)
	label.mouse_filter=Control.MOUSE_FILTER_IGNORE
	parent.add_child(label)
	return label

func _button(parent:Control, text:String, callback:Callable, strong:bool=false) -> Button:
	var btn := Button.new()
	btn.text=text
	btn.custom_minimum_size=Vector2(110,50)
	var fill := Color("#71503a") if strong else Color("#273a3b")
	btn.add_theme_stylebox_override("normal",_sheet(fill,Color("#9e987c"),8))
	btn.add_theme_stylebox_override("hover",_sheet(fill.lightened(.18),GOLD,8))
	btn.add_theme_stylebox_override("pressed",_sheet(fill.lightened(.28),GOLD,8))
	btn.pressed.connect(callback)
	parent.add_child(btn)
	return btn

func _heading(title:String,sub:String) -> void:
	var bar := HBoxContainer.new()
	stack.add_child(bar)
	var titles := VBoxContainer.new()
	titles.add_theme_constant_override("separation",0)
	bar.add_child(titles)
	_line(titles,sub,15,MUTED)
	_line(titles,title,34,GOLD)
	_gap(bar)
	_button(bar,"返回地图",func(): dismissed.emit())

func _clear(next:String) -> void:
	page=next
	for child in stack.get_children():
		stack.remove_child(child)
		child.queue_free()

func _start(record:Dictionary,side:String) -> int:
	if record.has("before"):
		return record.before[side]
	var total := int(record[side])
	for round_data in record.rounds:
		total += int(round_data.lost if side=="army" else round_data.inflicted)
	return total

func _date(record:Dictionary) -> String:
	var epoch := int(record.at)+int(Time.get_time_zone_from_system().bias)*60
	return Time.get_datetime_string_from_unix_time(epoch,true)

func _verdict(record:Dictionary) -> String:
	return "攻克" if record.guards==0 else "退兵"

func _portrait(parent:Control,unit:Dictionary,compact:bool) -> void:
	var card := VBoxContainer.new()
	card.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	card.add_theme_constant_override("separation",0)
	card.clip_contents=true
	parent.add_child(card)
	var graphic := TextureRect.new()
	graphic.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
	graphic.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_COVERED
	graphic.size_flags_vertical=Control.SIZE_EXPAND_FILL
	graphic.custom_minimum_size.y=48 if compact else 95
	graphic.mouse_filter=Control.MOUSE_FILTER_IGNORE
	if not textures.has(unit.art):
		textures[unit.art]=load("res://art/%s.webp" % unit.art)
	var portrait:Texture2D=textures[unit.art]
	if compact:
		var crop := AtlasTexture.new()
		crop.atlas=portrait
		var size_px := portrait.get_size()
		crop.region=Rect2(0,size_px.y*0.08,size_px.x,size_px.y*0.33)
		graphic.texture=crop
	else:
		graphic.texture=portrait
	if unit.left==0:
		graphic.modulate=Color("#a6abab")
	card.add_child(graphic)
	var label := _line(card,unit.name,16 if compact else 22)
	label.clip_text=true
	if not compact:
		_line(card,"%s   %d / %d" % [unit.arm,unit.left,unit.start],16,JADE if unit.left else COPPER)

func _side(parent:Control,record:Dictionary,side:String,compact:bool) -> void:
	var mine := side=="army"
	var tint := JADE if mine else COPPER
	var panel := PanelContainer.new()
	panel.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	panel.mouse_filter=Control.MOUSE_FILTER_IGNORE
	panel.add_theme_stylebox_override("panel",_sheet(PANEL if mine else Color("#382f2d"),tint.darkened(.47),8 if compact else 14))
	parent.add_child(panel)
	var content := VBoxContainer.new()
	content.mouse_filter=Control.MOUSE_FILTER_IGNORE
	panel.add_child(content)
	var caption := HBoxContainer.new()
	content.add_child(caption)
	_line(caption,"栖鹭府军" if mine else "麦汀守军",17 if compact else 23,tint)
	_gap(caption)
	var before := _start(record,side)
	_line(caption,"%d / %d" % [record[side],before],17 if compact else 24)
	var gauge := ProgressBar.new()
	gauge.show_percentage=false
	gauge.custom_minimum_size.y=4 if compact else 7
	gauge.max_value=maxi(1,before)
	gauge.value=record[side]
	gauge.add_theme_stylebox_override("background",_sheet(Color("#132020"),Color("#132020"),0))
	gauge.add_theme_stylebox_override("fill",_sheet(tint,tint,0))
	content.add_child(gauge)
	var units:Array=record.get("units",{}).get(side,[])
	if units.is_empty():
		_line(content,"旧报仅存全军兵力",16,MUTED)
		return
	var portraits := HBoxContainer.new()
	portraits.size_flags_vertical=Control.SIZE_EXPAND_FILL
	portraits.mouse_filter=Control.MOUSE_FILTER_IGNORE
	portraits.add_theme_constant_override("separation",5 if compact else 9)
	content.add_child(portraits)
	for unit in units:
		_portrait(portraits,unit,compact)

func show_result(record:Dictionary, archive:Array, latest_id:int, archived:bool=false) -> void:
	current=record
	records=archive
	active_id=latest_id
	from_book=archived
	_clear("result")
	var site:String=current.get("site","麦汀")
	_heading(_verdict(current)+site,"河防演练   /   战果     ·     "+_date(current))
	var sides := HBoxContainer.new()
	sides.size_flags_vertical=Control.SIZE_EXPAND_FILL
	sides.add_theme_constant_override("separation",16)
	stack.add_child(sides)
	_side(sides,current,"army",false)
	_side(sides,current,"guards",false)
	var tally := HBoxContainer.new()
	stack.add_child(tally)
	_line(tally,"交锋 %d 回合    ·    我军损失 %d    ·    守军损失 %d" % [
		current.rounds.size(),_start(current,"army")-int(current.army),_start(current,"guards")-int(current.guards)],19)
	var nav := HBoxContainer.new()
	stack.add_child(nav)
	_button(nav,"逐回合",_rounds,true)
	_button(nav,"军报簿",func(): show_archive(records,active_id))
	_gap(nav)
	if active_id==int(current.id):
		_button(nav,"重新演练",func(): exercise.emit())

func _rounds() -> void:
	_clear("rounds")
	_heading("交战经过","麦汀   /   "+_date(current))
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical=Control.SIZE_EXPAND_FILL
	stack.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	scroll.add_child(list)
	var army := _start(current,"army")
	var guards := _start(current,"guards")
	_line(list,"列阵       栖鹭府军  %d        麦汀守军  %d" % [army,guards],22,JADE)
	for i in current.rounds.size():
		var data:Dictionary=current.rounds[i]
		army-=int(data.lost)
		guards-=int(data.inflicted)
		var panel := PanelContainer.new()
		panel.add_theme_stylebox_override("panel",_sheet(PANEL,Color("#43504d"),12))
		list.add_child(panel)
		_line(panel,"第 %d 回合       我军损失 %d，余 %d        守军损失 %d，余 %d" % [i+1,data.lost,army,data.inflicted,guards],19)
	var nav := HBoxContainer.new()
	stack.add_child(nav)
	_button(nav,"返回战果",back)

func _archive_row(parent:Control,record:Dictionary) -> void:
	var frame := PanelContainer.new()
	frame.add_theme_stylebox_override("panel",_sheet(Color("#162526"),Color("#68746a"),8))
	parent.add_child(frame)
	var body := VBoxContainer.new()
	frame.add_child(body)
	_line(body,"%s%s      ·      %s     ›" % [_verdict(record),record.get("site","麦汀"),_date(record)],19,GOLD)
	var sides := HBoxContainer.new()
	sides.custom_minimum_size.y=135
	sides.add_theme_constant_override("separation",8)
	body.add_child(sides)
	_side(sides,record,"army",true)
	_side(sides,record,"guards",true)
	# Children ignore taps so a card is one focusable target. PASS preserves touch scrolling.
	var open := Button.new()
	open.flat=true
	open.accessibility_name="查看麦汀战报 "+_date(record)
	open.mouse_filter=Control.MOUSE_FILTER_PASS
	open.mouse_default_cursor_shape=Control.CURSOR_POINTING_HAND
	open.add_theme_stylebox_override("normal",StyleBoxEmpty.new())
	open.add_theme_stylebox_override("hover",StyleBoxEmpty.new())
	open.add_theme_stylebox_override("pressed",StyleBoxEmpty.new())
	frame.add_child(open)
	open.pressed.connect(func(): show_result(record,records,active_id,true))

func show_archive(archive:Array, latest_id:int) -> void:
	records=archive
	active_id=latest_id
	_clear("book")
	_heading("麦汀军报簿","河防演练   /   共 %d 战" % records.size())
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical=Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	stack.add_child(scroll)
	var list := VBoxContainer.new()
	list.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation",10)
	scroll.add_child(list)
	if records.is_empty():
		_line(list,"首次交战结算后，军报会保存在这里。",20,MUTED)
	for record in records:
		_archive_row(list,record)

func back() -> void:
	if page=="rounds":
		show_result(current,records,active_id,from_book)
	elif page=="result" and from_book:
		show_archive(records,active_id)
	else:
		dismissed.emit()
