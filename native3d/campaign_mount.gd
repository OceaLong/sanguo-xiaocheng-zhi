extends RefCounted
const Sculpt=preload("res://atelier_mesh.gd")
const DARK=Color("#38332f")
const TACK=Color("#514037")
const BRASS=Color("#aa8b56")

# The withers, sloping croup, neck and muzzle use separate volumes; paired reins
# run from the bit to the saddle without billboarding in a camera close-up.
static func build(b:Sculpt,bay:Color,saddle:Color,detail:bool=true) -> void:
	var sides:=22 if detail else 12
	b.ball(Vector3(0,1.04,-.055),Vector3(.256,.314,.588),bay,b.HAIR,sides,12)
	b.ball(Vector3(0,1.09,-.384),Vector3(.242,.287,.309),bay,b.HAIR,sides,10)
	b.ball(Vector3(0,1.14,.28),Vector3(.241,.319,.308),bay,b.HAIR,sides,12)
	b.loft(Vector3.ZERO,[Vector4(1.06,.203,.225,.32),Vector4(1.26,.187,.217,.386),Vector4(1.42,.145,.187,.451),Vector4(1.54,.113,.136,.533),Vector4(1.62,.090,.090,.588)],bay,b.HAIR,0.,sides)
	for flank:float in [-1.,1.]:
		for front in [false,true]:
			var x:=flank*.162
			var z:=.319 if front else -.391
			var p:=Vector3(x,1.056,z)
			var knee:=Vector3(x*1.08,.576,z+(.04 if front else .165)+flank*.043)
			var ankle:=Vector3(x*1.13,.175,z+(.072 if front else -.033)+flank*.078)
			var fetlock:=Vector3(ankle.x,.112,ankle.z+.026)
			b.rod(p,knee,.102 if front else .135,.058,bay,b.HAIR,12)
			b.ball(knee,Vector3(.061,.075,.065),bay,b.HAIR,12,6)
			b.rod(knee,ankle,.047,.031,bay.darkened(.26),b.HAIR,10)
			b.ball(ankle,Vector3(.043,.044,.046),DARK,b.HAIR,10,6)
			b.rod(ankle,fetlock,.034,.045,DARK,b.HAIR,10)
			b.loft(Vector3(fetlock.x,0,fetlock.z),[Vector4(.039,.049,.080,.016),Vector4(.068,.050,.078,.014),Vector4(.111,.042,.052,0)],DARK,b.LACQUER,0.,12)
	b.loft(Vector3.ZERO,[Vector4(1.365,.067,.079,.788),Vector4(1.391,.087,.087,.801),Vector4(1.436,.088,.106,.780),Vector4(1.53,.110,.127,.710),Vector4(1.616,.109,.116,.638),Vector4(1.674,.088,.094,.604)],bay,b.HAIR,0.,sides)
	for s:float in [-1.,1.]:
		b.rod(Vector3(s*.058,1.652,.586),Vector3(s*.083,1.81,.55),.034,.002,bay,b.HAIR,10)
		b.ball(Vector3(s*.105,1.573,.700),Vector3(.013,.018,.023),DARK,b.LACQUER,10,6)
		b.ball(Vector3(s*.074,1.412,.849),Vector3(.014,.014,.02),DARK,b.HAIR,8,4)
		b.rod(Vector3(s*.088,1.43,.798),Vector3(s*.106,1.612,.613),.009,.008,TACK,b.HAIR,8)
		b.rod(Vector3(s*.084,1.427,.80),Vector3(s*.245,1.24,.18),.005,.004,TACK,b.HAIR,6)
		b.rod(Vector3(s*.245,1.24,.18),Vector3(s*.169,1.42,-.008),.005,.004,TACK,b.HAIR,6)
		if detail:
			b.ball(Vector3(s*.088,1.425,.815),Vector3(.012,.021,.022),BRASS,b.METAL,10,6)
	b.ball(Vector3(0,1.306,-.035),Vector3(.268,.076,.273),saddle,b.SILK,sides,8)
	b.ball(Vector3(0,1.352,-.021),Vector3(.155,.067,.220),TACK,b.HAIR,sides,8)
	for i in range(14 if detail else 6):
		var t:=i/(13. if detail else 5.)
		var a:=Vector3(.008*cos(i),1.32+t*.37,.259+t*.291)
		b.rod(a,a+Vector3(.018*sin(i*2.),-.072-.081*(1.-t),-.091),.039,.003,DARK,b.HAIR,7)
	for s:float in [-1.,1.]:
		b.quad(Vector3(s*.228,1.27,.19),Vector3(s*.232,1.27,-.24),Vector3(s*.243,.94,-.21),Vector3(s*.25,.947,.14),saddle,b.SILK)
		b.rod(Vector3(s*.252,.95,.125),Vector3(s*.247,.944,-.195),.008,.008,BRASS,b.SILK,6)
		if detail:
			b.rod(Vector3(s*.243,1.29,.02),Vector3(s*.295,.77,.065),.009,.009,TACK,b.HAIR,7)
			b.rod(Vector3(s*.297,.765,-.022),Vector3(s*.297,.765,.12),.011,.011,BRASS,b.METAL,7)
	b.rod(Vector3(0,1.242,-.60),Vector3(.025,.903,-.738),.068,.064,DARK,b.HAIR,12)
	b.rod(Vector3(.025,.903,-.738),Vector3(.099,.43,-.814),.063,.013,DARK,b.HAIR,12)
