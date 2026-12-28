import json,struct
t=json.load(open('models/nli-tokenizer.json', encoding='utf-8'))['model']['vocab']
with open('models/unigram.dat','wb') as f:
    f.write(struct.pack('<i',len(t)))
    for word,score in t:
        data=word.encode('utf8')
        f.write(struct.pack('<H',len(data))+data+struct.pack('<f',score))
