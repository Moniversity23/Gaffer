"""App icons and title art. python3 tools/assets/icons.py <goal-camera screenshot>"""
import sys, math, glob, subprocess, tempfile, os
import cairocffi as cairo
from PIL import Image, ImageEnhance
def icon(S, pad, out):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); c = cairo.Context(s); c.scale(S / 512, S / 512)
    c.set_source_rgb(.035, .05, .075); c.paint()
    for i in range(8): # mown stripes in perspective
        c.move_to(256 + (i - 4) * 46, 250); c.line_to(256 + (i - 3) * 46, 250); c.line_to(256 + (i - 3) * 190, 512); c.line_to(256 + (i - 4) * 190, 512); c.close_path(); c.set_source_rgb(*((.10, .36, .17) if i % 2 else (.075, .29, .135))); c.fill()
    g = cairo.LinearGradient(0, 240, 0, 512); g.add_color_stop_rgba(0, .035, .05, .075, .85); g.add_color_stop_rgba(.5, .035, .05, .075, 0); c.set_source(g); c.rectangle(0, 240, 512, 272); c.fill()
    for x in (92, 420): # floodlights
        g = cairo.RadialGradient(x, 92, 0, x, 92, 190); g.add_color_stop_rgba(0, 1, 1, 1, .9); g.add_color_stop_rgba(.1, .8, .88, 1, .45); g.add_color_stop_rgba(1, .5, .65, 1, 0); c.set_source(g); c.paint()
    k = 1 - pad; c.translate(256, 256); c.scale(k, k); c.translate(-256, -256) # a bold slanted G cut like a shirt number
    c.transform(cairo.Matrix(1, 0, -.17, 1, 46, 0)); c.set_line_width(74); c.set_line_cap(cairo.LINE_CAP_BUTT); c.set_line_join(cairo.LINE_JOIN_MITER)
    def G(): c.move_to(362, 196); c.line_to(362, 176); c.curve_to(362, 122, 330, 108, 262, 108); c.curve_to(190, 108, 160, 126, 160, 184); c.line_to(160, 330); c.curve_to(160, 388, 190, 404, 262, 404); c.curve_to(330, 404, 362, 390, 362, 336); c.line_to(362, 268); c.line_to(262, 268)
    c.save(); c.translate(8, 14); G(); c.set_source_rgba(0, 0, 0, .55); c.stroke(); c.restore(); G(); c.set_source_rgb(1, .69, .125); c.stroke(); s.write_to_png(out)
if __name__ == '__main__':
    os.makedirs('public', exist_ok=True); icon(192, .0, 'public/icon-192.png'); icon(512, .0, 'public/icon-512.png'); icon(512, .22, 'public/icon-mask.png')
    if len(sys.argv) > 1:
        im = Image.open(sys.argv[1]).convert('RGB').resize((860, 1720), Image.LANCZOS); im = ImageEnhance.Contrast(im).enhance(1.12); im = ImageEnhance.Brightness(im).enhance(.92); im.crop((0, 60, 860, 1720)).save('public/assets/hero.webp', quality=78)
