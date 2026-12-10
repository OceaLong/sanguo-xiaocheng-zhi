extends PanelContainer

signal activated(id:String,value:Variant)
const Palette=preload("res://campaign_theme.gd")
var title:=Palette.label("",27,Palette.GOLD)
var scroll:=ScrollContainer.new()
var body:=VBoxContainer.new()
var page_key:=""
var signature:=""
var entry_values:Dictionary={}
var scroll_offsets:Dictionary={}
var restore_serial:=0
var touch_index:=-1
var touch_origin:=Vector2.ZERO
var touch_scroll:=0
var touch_dragging:=false
var ignore_mouse_release_until:=0
var countdowns:Dictionary={}

func _ready() -> void:
	add_theme_stylebox_override("panel",Palette.panel(18,14))
	var column:=VBoxContainer.new()
	column.add_theme_constant_override("separation",12)
	add_child(column)
	var head:=HBoxContainer.new()
	column.add_child(head)
	title.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	title.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
	head.add_child(title)
	head.add_child(Palette.button("返回",func(): activated.emit("back",null)))
	column.add_child(HSeparator.new())
	scroll.size_flags_vertical=Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus=true
	scroll.scroll_deadzone=12
	column.add_child(scroll)
	body.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation",11)
	scroll.add_child(body)

func _input(event:InputEvent) -> void:
	if not is_visible_in_tree():return
	if event is InputEventScreenTouch:
		if event.pressed:
			ignore_mouse_release_until=0
			var scrollbar:=scroll.get_v_scroll_bar()
			if touch_index==-1 and scroll.get_global_rect().has_point(event.position) and not scrollbar.get_global_rect().has_point(event.position):
				touch_index=event.index
				touch_origin=event.position
				touch_scroll=scroll.scroll_vertical
				touch_dragging=false
		elif event.index==touch_index:
			if touch_dragging:
				body.propagate_notification(Control.NOTIFICATION_SCROLL_END)
				ignore_mouse_release_until=Time.get_ticks_msec()+100
				get_viewport().set_input_as_handled()
			touch_index=-1
			touch_dragging=false
	elif event is InputEventScreenDrag and event.index==touch_index:
		var distance:Vector2=event.position-touch_origin
		if not touch_dragging and absf(distance.y)>scroll.scroll_deadzone and absf(distance.y)>absf(distance.x):
			touch_dragging=true
			# Cancel a pending button press before the same gesture moves the page.
			body.propagate_notification(Control.NOTIFICATION_SCROLL_BEGIN)
		if touch_dragging:
			scroll.scroll_vertical=touch_scroll-roundi(distance.y)
			get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT:
		if event.pressed:ignore_mouse_release_until=0
		elif Time.get_ticks_msec()<ignore_mouse_release_until:get_viewport().set_input_as_handled()

func _text(key:String,px:int=18,color:Color=Palette.TEXT) -> Label:
	var text:=Palette.label(key,px,color)
	text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	text.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	return text

func _restore(value:int,serial:int) -> void:
	await get_tree().process_frame
	if serial==restore_serial:
		scroll.scroll_vertical=value

func present(frame:Dictionary) -> void:
	var key:="%s/%s/%s" % [frame.get("view",""),frame.get("mode",""),frame.get("title","")]
	var sections:Array=frame.get("sections",[])
	var contents:=JSON.stringify(sections)
	if page_key==key and signature==contents:
		return
	if not page_key.is_empty():
		scroll_offsets[page_key]=scroll.scroll_vertical
	if key!=page_key:
		entry_values.clear()
	page_key=key
	signature=contents
	title.text=str(frame.get("title","军情"))
	var stage:Dictionary=frame.get("stage",{})
	var officers:Array=stage.get("officers",[])
	if stage.get("kind")=="officer" and not str(stage.get("focusId","")).is_empty() and not officers.is_empty():
		var rarity:=clampi(int(officers[0].get("rarity",0)),0,5)
		if rarity>0:title.text+="  "+"★".repeat(rarity)
	Palette.clear(body)
	countdowns.clear()
	for section in sections:
		var name_text:=str(section.get("title",""))
		if not name_text.is_empty() and name_text!=str(frame.get("title","")):
			var subtitle:=_text(name_text,21,Palette.GOLD)
			subtitle.custom_minimum_size.y=38
			body.add_child(subtitle)
		var flow:HFlowContainer
		for entry in section.get("rows",[]):
			var tag:=str(entry.get("kind","text"))
			var caption:=str(entry.get("label",""))
			var detail:=str(entry.get("detail",""))
			if tag=="action" and detail.is_empty() and caption.length()<=8:
				if not flow:
					flow=HFlowContainer.new()
					flow.add_theme_constant_override("h_separation",6)
					flow.add_theme_constant_override("v_separation",5)
					body.add_child(flow)
				_action(flow,entry)
			else:
				flow=null
				match tag:
					"countdown":
						var timer_label:=_text(caption,19,Palette.GOLD)
						body.add_child(timer_label)
						countdowns[timer_label]=int(entry.at)
					"table": _table(entry)
					"action": _action(body,entry)
					"select": _select(entry)
					"input": _input_row(entry)
					_:
						if not caption.is_empty():body.add_child(_text(caption,20,Palette.GOLD if caption.begins_with("★") else Palette.TEXT))
						if not detail.is_empty():body.add_child(_text(detail,17,Palette.SECONDARY))
	restore_serial+=1
	_restore(int(scroll_offsets.get(key,0)),restore_serial)

func update_countdowns(now:int) -> void:
	for node:Label in countdowns:
		node.text=Palette.remaining(int(countdowns[node]),now)

func _action(parent:Control,row:Dictionary) -> void:
	var id:=str(row.get("id",""))
	var b:=Palette.button(str(row.label),func(): activated.emit(id,null),bool(row.get("active",false)))
	b.disabled=bool(row.get("disabled",false))
	if parent==body:
		b.alignment=HORIZONTAL_ALIGNMENT_LEFT
		b.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
		var detail:=str(row.get("detail",""))
		if not detail.is_empty():
			b.text=""
			var content:=VBoxContainer.new()
			content.mouse_filter=Control.MOUSE_FILTER_IGNORE
			content.size_flags_vertical=Control.SIZE_SHRINK_BEGIN
			content.add_theme_constant_override("separation",5)
			var margin:=MarginContainer.new()
			for side in ["left","right"]:margin.add_theme_constant_override("margin_"+side,14)
			for side in ["top","bottom"]:margin.add_theme_constant_override("margin_"+side,11)
			margin.mouse_filter=Control.MOUSE_FILTER_IGNORE
			margin.add_child(content)
			b.add_child(margin)
			margin.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
			content.add_child(_text(str(row.label),19,Palette.GOLD if row.get("active",false) else Palette.TEXT))
			content.add_child(_text(detail,16,Palette.SECONDARY))
			# The button owns hit testing, while its two text weights share its width.
			content.minimum_size_changed.connect(func(): b.custom_minimum_size.y=maxf(72.,content.get_combined_minimum_size().y+22.))
			b.custom_minimum_size.y=82
	b.set_meta("action_id",id)
	parent.add_child(b)

func _select(row:Dictionary) -> void:
	var caption:=str(row.get("label",""))
	if not caption.is_empty():body.add_child(_text(caption,17,Palette.SECONDARY))
	var opt:=OptionButton.new()
	opt.fit_to_longest_item=false
	opt.custom_minimum_size.y=50
	Palette.skin(opt)
	var choices:Array=row.get("choices",[])
	var current:=str(row.get("value",""))
	var selected_index:=-1
	for i in choices.size():
		var choice:Dictionary=choices[i]
		opt.add_item(str(choice.get("label",choice.get("value",""))))
		opt.set_item_disabled(i,bool(choice.get("disabled",false)))
		if str(choice.get("value",""))==current:
			selected_index=i
	opt.select(selected_index)
	opt.disabled=bool(row.get("disabled",false)) or choices.is_empty()
	opt.item_selected.connect(func(i:int): activated.emit(str(row.id),str(choices[i].value)))
	opt.set_meta("action_id",str(row.id))
	body.add_child(opt)
	var detail:=str(row.get("detail",""))
	if not detail.is_empty():body.add_child(_text(detail,17,Palette.SECONDARY))

func _input_row(row:Dictionary) -> void:
	var id:=str(row.get("id",""))
	var caption:=str(row.get("label",""))
	if not caption.is_empty():body.add_child(_text(caption,17,Palette.SECONDARY))
	var lane:=HBoxContainer.new()
	body.add_child(lane)
	var edit:=LineEdit.new()
	edit.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	edit.custom_minimum_size.y=48
	edit.placeholder_text=str(row.get("placeholder",""))
	edit.text=str(entry_values.get(id,row.get("value","")))
	edit.editable=not bool(row.get("disabled",false))
	edit.set_meta("action_id",id)
	lane.add_child(edit)
	edit.text_changed.connect(func(value:String): entry_values[id]=value)
	edit.text_submitted.connect(func(value:String): activated.emit(id,value))
	var send:=Palette.button("确定",func(): activated.emit(id,edit.text))
	send.disabled=not edit.editable
	lane.add_child(send)

func _table(row:Dictionary) -> void:
	var columns:Array=row.get("columns",[])
	var table_rows:Array=row.get("cells",[])
	if columns.is_empty():return
	var surface:=ScrollContainer.new()
	surface.vertical_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
	surface.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_AUTO
	body.add_child(surface)
	var grid:=GridContainer.new()
	grid.columns=columns.size()
	grid.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation",1)
	grid.add_theme_constant_override("v_separation",1)
	surface.add_child(grid)
	var lines:=[columns]
	lines.append_array(table_rows)
	for i in lines.size():
		var values=lines[i]
		for c in columns.size():
			var panel:=PanelContainer.new()
			panel.add_theme_stylebox_override("panel",Palette.box(Palette.SHELL if i==0 else Palette.DEEP,Palette.RULE,6,5))
			panel.size_flags_horizontal=Control.SIZE_EXPAND_FILL
			var text:=Palette.label(str(values[c]) if c<values.size() else "",16,Palette.GOLD if i==0 else Palette.TEXT)
			text.horizontal_alignment=HORIZONTAL_ALIGNMENT_LEFT if c==0 else HORIZONTAL_ALIGNMENT_CENTER
			panel.add_child(text)
			grid.add_child(panel)
