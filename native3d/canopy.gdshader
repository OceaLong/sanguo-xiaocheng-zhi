shader_type spatial;
render_mode cull_disabled;
uniform sampler2D leaves : source_color, filter_linear_mipmap_anisotropic;
uniform vec4 bark : source_color = vec4(.29,.24,.175,1.);
void fragment(){
	if(UV.x<0.){
		ALBEDO=bark.rgb;
	} else {
		vec4 patch=texture(leaves,UV);
		if(patch.a<.37){discard;}
		float tone=clamp(.64+.36*COLOR.g,0.,1.);
		ALBEDO=patch.rgb*vec3(.68,.87,.73)*tone;
	}
	ROUGHNESS=.91;
	BACKLIGHT=ALBEDO*.12;
	SPECULAR=.12;
}
