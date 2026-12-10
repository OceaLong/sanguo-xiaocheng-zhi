shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform sampler2D faces : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D wood_grain : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D stone_grain : filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 local;
void vertex(){local=VERTEX;}
void fragment(){
	vec3 dye=COLOR.rgb;
	if(!OUTPUT_IS_SRGB){dye=pow(dye,vec3(2.2));}
	float type=UV2.x;
	ROUGHNESS=.82;
	SPECULAR=.26;
	if(type<.5){
		// A woven lozenge passed through the warp on dyed silk.
		vec2 q=vec2(local.x+local.z*.5,local.y);
		float grain=texture(wood_grain,q*24.).b;
		float warp=.5+.5*cos(q.x*1860.);
		float weft=.5+.5*cos(q.y*1720.);
		float loom=.5+.5*cos((q.x+q.y*1.8)*85.)*cos((q.x-q.y*1.8)*85.);
		float detail=1.-smoothstep(.00020,.0012,fwidth(q.x)+fwidth(q.y));
		dye*=.75+.30*grain+.055*smoothstep(.70,.96,loom)+detail*.044*(warp+weft-1.);
		ROUGHNESS=.75;
	}else if(type<1.5){
		vec2 p=UV*vec2(25.,9.);
		p.x+=.50*floor(p.y);
		vec2 f=fract(p);
		float edge=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
		float plate=smoothstep(.012,.075,edge);
		float stitch=1.-smoothstep(.065,.115,length((f-vec2(.22,.72))*vec2(.9,1.2)));
		dye*=.58+.43*plate+.14*(1.-f.y);
		dye=mix(dye,dye*1.48+vec3(.025),stitch);
		ROUGHNESS=.49+.15*(1.-plate);
		METALLIC=.38*plate;
	}else if(type<2.5){
		dye*=.71+.32*texture(wood_grain,vec2(local.x*20.+local.z*22.,local.y*1.6)).b;
		ROUGHNESS=.69;
	}else if(type<3.5){
		float pitted=texture(stone_grain,local.xy*31.+local.z*13.).b;
		dye*=.77+.32*pitted;
		METALLIC=.62;
		ROUGHNESS=.42+.16*(1.-pitted);
		SPECULAR=.38;
	}else if(type<4.5){
		float pore=texture(stone_grain,local.xy*71.+local.z*23.).b;
		dye*=.96+.065*pore;
		ROUGHNESS=.72+.11*pore;
		SPECULAR=.23;
	}else if(type<5.5){
		dye=mix(dye,texture(faces,UV).rgb,UV2.y);
		ROUGHNESS=.73;
		SPECULAR=.23;
	}else if(type<6.5){
		dye*=.69+.61*texture(wood_grain,UV).b;
	}else if(type<7.5){
		dye*=.66+.65*texture(stone_grain,UV).b;
	}else if(type<8.5){
		dye*=.90+.16*texture(stone_grain,UV*4.).b;
	}else if(type<9.5){
		ROUGHNESS=.47;
	}else{
		float strand=.5+.5*cos(UV.x*963.+UV.y*14.);
		float fine=1.-smoothstep(.001,.008,fwidth(UV.x));
		dye*=.90+.16*strand*fine;
		ROUGHNESS=.54+.12*(1.-strand*fine);
		SPECULAR=.42;
	}
	ALBEDO=dye;
}
