from pathlib import Path
from io import BytesIO
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont
root=Path(__file__).resolve().parents[1]/'public/fonts'
for source,target in [('contact-score/Anybody-source.ttf','anybody'),('type-study/sourcesans3-0.ttf','source-400'),('type-study/sourcesans3-1.ttf','source-600')]:
    font=TTFont(root/source)
    if target=='anybody':
        font=instantiateVariableFont(font,{'wght':700,'wdth':(75,100,110)},inplace=False)
        stream=BytesIO();font.save(stream);stream.seek(0);font=TTFont(stream)
    options=subset.Options();options.layout_features=['*'];options.name_IDs=['*']
    sub=subset.Subsetter(options=options);sub.populate(unicodes=subset.parse_unicodes('U+0020-024F,U+0300-052F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF,U+2190-22FF'));sub.subset(font)
    font.flavor='woff2';path=root/'contact-score'/(target+'.woff2');font.save(path);print(path.name,path.stat().st_size)
