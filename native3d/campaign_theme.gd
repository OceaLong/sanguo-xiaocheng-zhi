extends RefCounted

const INK := Color("#25282bf5")
const DEEP := Color("#1d2023f5")
const SHELL := Color("#37393bf2")
const TEXT := Color("#eee9df")
const SECONDARY := Color("#b8b6ae")
const GOLD := Color("#e3c895")
const EDGE := Color("#96866a")
const RULE := Color("#55534d")
const SELECTED := Color("#643a31")
const RED := Color("#9d4b3c")
const BODY_FONT=preload("res://art/fonts/campaign-sans.otf")
const TITLE_FONT=preload("res://art/fonts/campaign-serif.otf")

static func remaining(at:int,now:int) -> String:
	var s:=maxi(0,ceili((at-now)/1000.0))
	return "%d时%02d分%02d秒" % [s/3600,s%3600/60,s%60] if s>=3600 else "%02d:%02d" % [s/60,s%60]

static func box(bg:Color,edge:Color,x:int=10,y:int=4) -> StyleBoxFlat:
	var style:=StyleBoxFlat.new()
	style.bg_color=bg
	style.border_color=edge
	style.set_border_width_all(1)
	style.content_margin_left=x
	style.content_margin_right=x
	style.content_margin_top=y
	style.content_margin_bottom=y
	style.corner_radius_top_left=2
	style.corner_radius_top_right=2
	style.corner_radius_bottom_left=2
	style.corner_radius_bottom_right=2
	return style

static func panel(x:int=14,y:int=12) -> StyleBoxTexture:
	# A shaded lacquer ground keeps text readable over both daylight and interiors.
	var gradient:=Gradient.new()
	gradient.set_color(0,Color("#343437fa"))
	gradient.set_color(1,Color("#1e2225fa"))
	var texture:=GradientTexture2D.new()
	texture.gradient=gradient
	texture.width=64
	texture.height=256
	texture.fill_from=Vector2(.1,0)
	texture.fill_to=Vector2(.8,1)
	var style:=StyleBoxTexture.new()
	style.texture=texture
	style.content_margin_left=x
	style.content_margin_right=x
	style.content_margin_top=y
	style.content_margin_bottom=y
	return style

static func label(caption:String,px:int=18,ink:Color=TEXT) -> Label:
	var item:=Label.new()
	item.text=caption
	item.mouse_filter=Control.MOUSE_FILTER_IGNORE
	item.add_theme_font_size_override("font_size",px)
	item.add_theme_color_override("font_color",ink)
	if px>=21:item.add_theme_font_override("font",TITLE_FONT)
	return item

static func skin(button:Button,active:bool=false) -> void:
	var base:=SELECTED if active else SHELL
	var normal:=box(base,EDGE if active else RULE,14,8)
	normal.border_width_bottom=3 if active else 1
	normal.shadow_color=Color(0,0,0,.20)
	normal.shadow_size=2
	normal.shadow_offset=Vector2(0,2)
	button.add_theme_stylebox_override("normal",normal)
	button.add_theme_stylebox_override("pressed",box(RED,GOLD,14,8))
	button.add_theme_stylebox_override("hover",box(base.lightened(.10),EDGE,14,8))
	button.add_theme_stylebox_override("disabled",box(Color("#222e2f"),Color("#424e49")))
	button.add_theme_color_override("font_color",GOLD if active else TEXT)
	button.add_theme_color_override("font_disabled_color", Color("#a1aba2"))
	button.add_theme_font_size_override("font_size",18)

static func button(caption:String,action:Callable,active:bool=false) -> Button:
	var item:=Button.new()
	item.text=caption
	item.custom_minimum_size=Vector2(62,48)
	skin(item,active)
	item.pressed.connect(action)
	return item

static func make_theme() -> Theme:
	var t:=Theme.new()
	t.default_font=BODY_FONT
	t.default_font_size=19
	t.set_color("font_color","Label",TEXT)
	t.set_color("font_color","LineEdit",TEXT)
	t.set_color("font_color","PopupMenu",TEXT)
	t.set_color("font_hover_color","PopupMenu",GOLD)
	t.set_stylebox("separator","HSeparator",box(RULE,RULE,0,0))
	t.set_constant("separation","HSeparator",12)
	t.set_stylebox("panel","PopupMenu",box(INK,EDGE,9,8))
	t.set_stylebox("hover","PopupMenu",box(SELECTED,GOLD,9,8))
	t.set_constant("v_separation","PopupMenu",14)
	t.set_stylebox("normal","LineEdit",box(DEEP,RULE,10,8))
	t.set_stylebox("grabber","VScrollBar",box(EDGE,EDGE,2,2))
	var focus:=box(Color.TRANSPARENT,GOLD,2,2)
	focus.draw_center=false
	focus.set_border_width_all(2)
	for kind in ["Button","OptionButton","LineEdit"]:
		t.set_stylebox("focus",kind,focus)
	return t

static func clear(parent:Node) -> void:
	for child in parent.get_children():
		parent.remove_child(child)
		child.queue_free()
