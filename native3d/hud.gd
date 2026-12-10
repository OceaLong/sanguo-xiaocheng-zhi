extends CanvasLayer

signal command(action:String)
var root := Control.new()
var top := HBoxContainer.new()
var footer := HBoxContainer.new()
var place := Label.new()
var subtitle := Label.new()
var status := Label.new()
var guide := Label.new()
var action := Button.new()
var clean := Button.new()
const Book = preload("res://result_book.gd")
var report_overlay:Book
var header_buttons:HBoxContainer
var guide_button:Button
var gate_button:Button
var wide_button:Button
var landmark_layer := Control.new()
var landmarks := {}
var field_note := PanelContainer.new()
var site_name := Label.new()
var site_facts := Label.new()
var site_order := Button.new()
var selected_site := ""
var current_phase := ""
var last_status := ""

func _skin(fill:Color,border:Color,margin:float=12) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color=fill
	s.border_color=border
	s.set_border_width_all(1)
	s.set_corner_radius_all(4)
	s.content_margin_left=margin
	s.content_margin_right=margin
	s.content_margin_top=8
	s.content_margin_bottom=8
	return s

func _style_button(b:Button, strong:bool=false) -> void:
	b.custom_minimum_size=Vector2(82,52)
	var color := Color("#884b36") if strong else Color("#222f31e8")
	b.add_theme_stylebox_override("normal",_skin(color,Color("#a49b79"),16))
	b.add_theme_stylebox_override("hover",_skin(color.lightened(.12),Color("#e1c28c"),16))
	b.add_theme_stylebox_override("pressed",_skin(color.lightened(.22),Color("#e9c992"),16))
	b.add_theme_font_size_override("font_size",19)

func _button(host:Control,caption:String,operation:String) -> Button:
	var b := Button.new()
	b.text=caption
	_style_button(b)
	b.pressed.connect(func(): command.emit(operation))
	host.add_child(b)
	return b

func _panel() -> PanelContainer:
	var p := PanelContainer.new()
	p.mouse_filter=Control.MOUSE_FILTER_IGNORE
	p.add_theme_stylebox_override("panel",_skin(Color("#1d292be8"),Color("#aba38087"),16))
	return p

func _edges(node:Control,preset:Control.LayoutPreset,l:int,t:int,r:int,b:int) -> void:
	node.set_anchors_and_offsets_preset(preset)
	node.offset_left=l
	node.offset_top=t
	node.offset_right=r
	node.offset_bottom=b

func build() -> void:
	add_child(root)
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var font := SystemFont.new()
	font.font_names=PackedStringArray(["Noto Sans CJK SC","Noto Sans SC","Droid Sans Fallback","PingFang SC","sans-serif"])
	var theme := Theme.new()
	theme.default_font=font
	theme.default_font_size=19
	root.theme=theme
	_build_landmarks()
	root.add_child(top)
	_edges(top,Control.PRESET_TOP_WIDE,20,17,-20,81)
	top.mouse_filter=Control.MOUSE_FILTER_IGNORE
	top.add_theme_constant_override("separation",8)
	var identity := _panel()
	top.add_child(identity)
	var names := VBoxContainer.new()
	names.mouse_filter=Control.MOUSE_FILTER_IGNORE
	identity.add_child(names)
	place.text="栖鹭府"
	place.add_theme_font_size_override("font_size",26)
	subtitle.text="川陵河防　·　实景演练"
	subtitle.add_theme_font_size_override("font_size",14)
	subtitle.modulate=Color("#e0cca1")
	names.add_child(place)
	names.add_child(subtitle)
	var spacer := Control.new()
	spacer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	spacer.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	top.add_child(spacer)
	header_buttons=HBoxContainer.new()
	header_buttons.mouse_filter=Control.MOUSE_FILTER_IGNORE
	header_buttons.add_theme_constant_override("separation",7)
	top.add_child(header_buttons)
	wide_button=_button(header_buttons,"全景","wide")
	gate_button=_button(header_buttons,"城门","gate")
	_button(header_buttons,"绕城","orbit")
	_button(header_buttons,"军报","book")
	root.add_child(clean)
	_edges(clean,Control.PRESET_TOP_RIGHT,-98,103,-20,153)
	clean.text="净景"
	_style_button(clean)
	clean.pressed.connect(func():
		top.visible=not top.visible
		footer.visible=top.visible
		landmark_layer.visible=top.visible
		clean.text="净景" if top.visible else "返回"
	)
	root.add_child(footer)
	_edges(footer,Control.PRESET_BOTTOM_WIDE,20,-107,-20,-18)
	footer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	footer.add_theme_constant_override("separation",12)
	var orders := _panel()
	orders.size_flags_vertical=Control.SIZE_SHRINK_END
	footer.add_child(orders)
	var lines := VBoxContainer.new()
	lines.mouse_filter=Control.MOUSE_FILTER_IGNORE
	orders.add_child(lines)
	status.add_theme_font_size_override("font_size",21)
	lines.add_child(status)
	guide.add_theme_font_size_override("font_size",16)
	guide.modulate=Color("#e0d5b7")
	lines.add_child(guide)
	var spring := Control.new()
	spring.mouse_filter=Control.MOUSE_FILTER_IGNORE
	spring.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	footer.add_child(spring)
	guide_button=_button(footer,"指引","guide")
	guide_button.size_flags_vertical=Control.SIZE_SHRINK_END
	_style_button(action,true)
	action.custom_minimum_size=Vector2(166,62)
	action.size_flags_vertical=Control.SIZE_SHRINK_END
	action.pressed.connect(func():
		if current_phase=="ready":command.emit("start")
		elif current_phase=="reported": command.emit("report")
	)
	footer.add_child(action)

func _build_landmarks() -> void:
	root.add_child(landmark_layer)
	landmark_layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	landmark_layer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	for site in ["栖鹭府","麦汀"]:
		var marker := Button.new()
		marker.text=site
		marker.custom_minimum_size=Vector2(83,44)
		marker.add_theme_font_size_override("font_size",17)
		var color := Color("#72ad98") if site=="栖鹭府" else Color("#c29468")
		for state in ["normal","pressed","hover"]:
			marker.add_theme_stylebox_override(state,_skin(Color("#172e2bdd"),color,7))
		marker.pressed.connect(select_site.bind(site))
		landmark_layer.add_child(marker)
		landmarks[site]=marker
	field_note.add_theme_stylebox_override("panel",_skin(Color("#17292bf4"),Color("#9e9372"),14))
	landmark_layer.add_child(field_note)
	field_note.position=Vector2(20,105)
	var body := VBoxContainer.new()
	field_note.add_child(body)
	var head := HBoxContainer.new()
	body.add_child(head)
	site_name.size_flags_horizontal=Control.SIZE_EXPAND_FILL
	site_name.add_theme_font_size_override("font_size",24)
	head.add_child(site_name)
	var close := Button.new()
	close.text="收起"
	_style_button(close)
	close.pressed.connect(func(): select_site(""))
	head.add_child(close)
	site_facts.add_theme_font_size_override("font_size",17)
	body.add_child(site_facts)
	body.add_child(site_order)
	_style_button(site_order,true)
	site_order.pressed.connect(func():
		var op := "gate" if selected_site=="栖鹭府" else ("start" if current_phase=="ready" else "report")
		select_site("")
		command.emit(op)
	)
	field_note.hide()

func select_site(site:String) -> void:
	selected_site=site
	field_note.visible=site!=""
	for name_key in landmarks:
		landmarks[name_key].modulate=Color("#ffe8a2") if site==name_key else Color.WHITE
	if field_note.visible:
		_update_site()

func _update_site() -> void:
	if selected_site=="":
		return
	var home := selected_site=="栖鹭府"
	site_name.text=selected_site+("   府城" if home else "   渡口")
	if home:
		site_facts.text="我方据点　·　河防军出发地"
		site_order.text="察看城门"
		site_order.disabled=false
	else:
		var ready := current_phase=="ready"
		site_facts.text="守军 92 兵　·　我军 144 兵待发" if ready else ("战事已结　·　军报已归档" if current_phase=="reported" else "我部已发令　·　正在执行")
		site_order.text="出征麦汀" if ready else ("查看本战军报" if current_phase=="reported" else "军令执行中")
		site_order.disabled=current_phase in ["engaged","marching"]

func place_landmark(site:String,screen:Vector2,in_front:bool) -> void:
	var marker:Button=landmarks[site]
	marker.position=screen-marker.size*0.5
	marker.visible=in_front and root.get_rect().grow(-40).has_point(screen)

func camera_state(near_view:bool) -> void:
	if wide_button:
		wide_button.modulate=Color.WHITE if near_view else Color("#ffe2a6")
		gate_button.modulate=Color("#ffe2a6") if near_view else Color.WHITE

func update_march(march) -> void:
	current_phase=march.phase()
	var key := "%s-%s-%s" % [current_phase,march.remaining(),march.guide_hidden]
	if key==last_status:return
	last_status=key
	_update_site()
	guide.visible=not march.guide_hidden
	guide_button.text="指引" if march.guide_hidden else "收起指引"
	action.disabled=current_phase in ["marching","engaged"]
	match current_phase:
		"ready":
			status.text="栖鹭府南门　·　部队待命"
			guide.text="赵云、法正、廖化共领 144 兵，点「出征麦汀」发令。"
			action.text="出征麦汀"
		"marching":
			status.text="栖鹭府 → 麦汀　|　距抵达 %d 秒" % march.remaining()
			guide.text="青旗沿岸行军，交战结束后自动展示战果。"
			action.text="行军中"
		"engaged":
			status.text="麦汀交战中　|　距结算 %d 秒" % march.remaining()
			guide.text="双方已接触，结算后查看逐回合损兵。"
			action.text="交战中"
		"reported":
			status.text="麦汀战事已结　·　军报已归档"
			guide.text="点「查看本战军报」核对双方战损与经过。"
			action.text="查看本战军报"

func report_open() -> bool:
	return is_instance_valid(report_overlay)

func close_report() -> void:
	if report_open():
		report_overlay.queue_free()
		report_overlay=null

func _book() -> Book:
	if not report_open():
		report_overlay=Book.new()
		root.add_child(report_overlay)
		report_overlay.dismissed.connect(close_report)
		report_overlay.exercise.connect(func(): command.emit("again"))
	return report_overlay

func show_report(march) -> void:
	if not march.report.is_empty():
		_book().show_result(march.report,march.history,march.report.id)
		march.mark_presented()

func show_archive(march) -> void:
	_book().show_archive(march.history,march.report.get("id",-1))

func report_back() -> void:
	if report_open():
		report_overlay.back()
