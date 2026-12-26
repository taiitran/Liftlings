from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
g=dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',[
'0E1B1B1F1B1B1B','1E1B1B1E1B1B1E','0F18181818180F','1E1B1B1B1B1B1E','1F18181E18181F','1F18181E181818','0F18181B1B1B0F','1B1B1B1F1B1B1B','1E0C0C0C0C0C1E','0F030303031B0E','1B1B1E1C1E1B1B','1818181818181F','63777F6B636363','1B1B1F1F1F1B1B','0E1B1B1B1B1B0E','1E1B1B1B1E1818','0E1B1B1B1B1E07','1E1B1B1E1B1B1B','0F18180E03031E','3F3F0C0C0C0C0C','1B1B1B1B1B1B0E','333333331E1E0C','6363636B7F7763','33331E0C1E3333','33331E0C0C0C0C','1F03060C18181F',
'0E1B1B1B1B1B0E','0C1C0C0C0C0C1E','1E03030E18181F','1E03030E03031E','1B1B1B1F030303','1F18181E03031E','0F18181E1B1B0E','1F0303060C0C0C','0E1B1B0E1B1B0E','0E1B1B0F03031E']))
g.update(dict(zip('abcdefghijklmnopqrstuvwxyz',[
'00000E031F1B0F','18181E1B1B1B1E','00000F1818180F','03030F1B1B1B0F','00000E1B1F180F','070C1E0C0C0C0C','00000F1B1B1B0F030E','18181E1B1B1B1B','03000303030303','030003030303030306','18181B1E1C1E1B','06060606060603','0000767F6B6363','00001E1B1B1B1B','00000E1B1B1B0E','00001E1B1B1B1E1818','00000F1B1B1B0F0303','00000F0C0C0C0C','00000F180E031E','0C0C1F0C0C0C07','00001B1B1B1B0F','00003333331E0C','000063636B7F36','00001B1B0E1B1B','00001B1B1B1B0F031E','00001F030E181F'])))
g.update({' ':'00000000000000','!':'03030303030003','?':'1E03030E0C000C','.':'00000000000003',"'":'03030600000000','+':'0000040E040000',':':'00030000000300','-':'0000000F000000','/':'010103060C1810'})
font=FontBuilder(1000,isTTF=True)
chars={ord(c):'uni%04X'%ord(c) for c in g}
font.setupGlyphOrder(['.notdef']+list(chars.values()));font.setupCharacterMap(chars)
draw={'.notdef':TTGlyphPen(None).glyph()};adv={'.notdef':(600,0)}
for c,t in g.items():
 rows=list(bytes.fromhex(t));p=TTGlyphPen(None);width=max(a.bit_length() for a in rows)
 for i,row in enumerate(rows):
  bits=format(row,'0%db'%width)
  import re
  for m in re.finditer('1+',bits):
   l,r=m.start()*100,m.end()*100;y=(6-i)*100
   p.moveTo((l,y));p.lineTo((l,y+100));p.lineTo((r,y+100));p.lineTo((r,y));p.closePath()
 draw[chars[ord(c)]]=p.glyph();adv[chars[ord(c)]]=(100*(width+1) if c!=' ' else 300,0)
font.setupGlyf(draw);font.setupHorizontalMetrics(adv);font.setupHorizontalHeader(ascent=850,descent=-250)
font.setupNameTable({'familyName':'Liftbit','styleName':'Regular','fullName':'Liftbit','psName':'Liftbit'})
font.setupOS2(sTypoAscender=850,sTypoDescender=-250,usWinAscent=850,usWinDescent=250);font.setupPost();font.save('dist/liftbit.ttf')
