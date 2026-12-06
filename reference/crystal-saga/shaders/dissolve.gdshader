shader_type canvas_item;

uniform sampler2D noise_texture : filter_linear, repeat_enable;
uniform float dissolve_amount : hint_range(0.0, 1.0) = 0.0;
uniform float edge_width : hint_range(0.0, 0.3) = 0.08;
uniform vec4 edge_color : source_color = vec4(0.22, 0.74, 0.97, 1.0);

void fragment() {
	vec4 tex = texture(TEXTURE, UV);
	if (tex.a < 0.01) {
		discard;
	}

	float noise_val = texture(noise_texture, UV).r;
	float threshold = mix(-edge_width, 1.01, dissolve_amount);

	if (noise_val < threshold) {
		discard;
	}

	float edge_factor = 1.0 - smoothstep(threshold, threshold + edge_width, noise_val);
	vec3 final_rgb = mix(tex.rgb, edge_color.rgb, edge_factor);
	COLOR = vec4(final_rgb, tex.a);
}
