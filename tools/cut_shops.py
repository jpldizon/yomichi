"""Painted shop rooms: the room itself, the things people can stand behind (cut out of the painting by outline) and the
people in it. Coordinates are in the painting's own pixels (1672 x 941). Run: python3 tools/cut_shops.py"""
import cv2, json, os, numpy as np
A, O = 'tools/data/art3', 'public/art/shops'
def first(*fs): return next((f for f in fs if os.path.exists(f)), None)
ROOMS = {
  'ramen': {'src': f'{A}/v3_ramen_shop.png', 'things': {
    'table1': [(441,585),(529,546),(529,518),(552,511),(573,519),(574,532),(584,530),(584,495),(600,490),(617,495),(616,512),(733,541),(733,556),(722,562),(722,592),(745,606),(745,691),(706,711),(690,702),(684,726),(643,746),(596,730),(575,749),(560,743),(470,718),(432,703),(432,625),(455,612),(441,598)],
    'table2': [(820,695),(921,650),(921,622),(943,612),(962,620),(962,590),(980,586),(998,592),(995,612),(1138,638),(1138,655),(1126,662),(1126,696),(1161,710),(1161,800),(1122,824),(1105,815),(1097,850),(1055,880),(1000,865),(988,873),(970,873),(850,842),(808,826),(805,740),(838,722),(838,712),(820,707)],
    'counter': [(806,293),(950,323),(1110,371),(1345,421),(1480,448),(1480,470),(1400,520),(1400,640),(690,450),(684,330)]}},
  'konbini': {'src': first(f'{A}/v3_konbini_room.png', '/tmp/concepts/konbini-room.jpg'), 'things': {
    'shelf1': [(430,730),(434,690),(446,530),(482,506),(737,407),(806,418),(809,452),(820,462),(822,572),(831,580),(831,596),(566,758),(556,758)],
    'shelf2': [(807,818),(812,780),(832,602),(860,590),(1094,455),(1156,480),(1163,492),(1166,640),(1180,648),(1180,672),(958,840),(940,851)],
    'counter': [(1030,362),(1075,352),(1075,295),(1140,295),(1165,340),(1165,355),(1364,380),(1374,322),(1495,335),(1495,370),(1610,380),(1625,425),(1622,545),(1592,560),(1030,465)]}},
}
ROOMS['konbini-day'] = {'src': first(f'{A}/v3_konbini_day.png', '/tmp/concepts/konbini-day.jpg'), 'things': ROOMS['konbini']['things']}      # same layout, morning light
# people: sheet, size of the grid the outlines were measured in (1024 wide), then name -> box, floor/seat anchor, outline to remove
SEAT = 1024
PEOPLE = {
  'ramen': {'src': first(f'{A}/v3_ramen_customers.png', '/tmp/concepts/ramen-customers.jpg'), 'who': {
    'salaryman': [(120,0,320,288), (181,187), [(130,179),(142,180),(165,187),(190,189),(213,187),(221,199),(207,212),(205,222),(203,235),(214,243),(228,243),(236,250),(236,286),(130,286)]],
    'cardigan': [(420,0,600,288), (479,188), [(425,179),(436,181),(450,187),(480,189),(505,188),(508,196),(511,215),(517,235),(521,248),(536,264),(536,286),(425,286)]],
    'builder': [(700,0,900,288), (752,189), [(700,179),(712,182),(730,186),(760,190),(788,190),(794,198),(780,206),(778,222),(778,238),(794,247),(808,248),(808,286),(700,286)]],
    'student': [(120,282,320,576), (187,481), [(138,474),(148,477),(165,480),(190,484),(205,480),(224,481),(227,495),(222,505),(221,528),(228,538),(236,540),(236,576),(138,576)]],
    'silver': [(440,282,630,576), (485,480), [(438,472),(447,475),(465,480),(500,481),(522,486),(526,500),(526,520),(531,530),(544,534),(544,576),(438,576)]],
    'taxi': [(715,282,895,576), (764,482), [(715,472),(725,476),(745,480),(775,483),(803,483),(806,495),(801,505),(800,522),(808,540),(818,541),(818,576),(715,576)]]}},
  'konbini': {'src': first(f'{A}/v3_konbini_people.png', '/tmp/concepts/konbini-people.jpg'), 'who': {
    'clerk1': [(90,0,200,284), None, None], 'clerk2': [(335,10,430,284), None, None], 'trench': [(545,0,710,284), None, None], 'driver': [(775,0,965,284), None, None],
    'reader': [(60,284,210,576), None, None], 'grandpa': [(280,290,440,576), None, None], 'nurse': [(535,284,690,576), None, None], 'musician': [(755,320,980,576), None, None]}},
}
os.makedirs(O, exist_ok=True); meta = {}
for room, R in ROOMS.items():
    im = cv2.resize(cv2.imread(R['src']), (1672, 941), interpolation=cv2.INTER_LANCZOS4); cv2.imwrite(f'{O}/{room}.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 86]); meta[room] = {'things': {}, 'people': {}}
    for k, pts in R['things'].items():
        m = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(m, [np.int32(pts)], 255, cv2.LINE_AA); m = cv2.GaussianBlur(m, (0, 0), 0.7)
        x, y, w, h = cv2.boundingRect(np.int32(pts)); x, y = max(0, x-2), max(0, y-2); w, h = min(w+4, 1672-x), min(h+4, 941-y)
        cv2.imwrite(f'{O}/{room}-{k}.webp', np.dstack([im, m])[y:y+h, x:x+w], [cv2.IMWRITE_WEBP_QUALITY, 88]); meta[room]['things'][k] = [x, y]
for room, G in PEOPLE.items():
    im = cv2.imread(G['src']); s = im.shape[1] / SEAT
    for k, (box, seat, off) in G['who'].items():
        x0, y0, x1, y1 = [int(v * s) for v in box]; c = im[y0:y1, x0:x1]; c = cv2.copyMakeBorder(c, 4, 4, 4, 4, cv2.BORDER_CONSTANT, value=(255, 255, 255))
        near = (c.min(2) >= 243).astype(np.uint8); n, lab, st, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
        bg = lab == lab[0, 0]
        for j in range(1, n):          # gaps inside handles and between limbs: large, perfectly flat white
            q = c[lab == j]
            if j != lab[0, 0] and st[j][4] > 14 * s * s:
                if os.environ.get('SHOW'): print(room, k, st[j].tolist(), round(float(q.mean()), 2), round(float(q.min(1).mean()), 2))
                if q.min(1).mean() > 249: bg |= lab == j
        a = (~bg).astype(np.uint8) * 255
        n, lab, st, _ = cv2.connectedComponentsWithStats(a); keep = 1 + int(np.argmax(st[1:, 4])); a[(lab != keep)] = 0
        if off: q = np.int32([[(x*s - x0 + 4), (y*s - y0 + 4)] for x, y in off]); cv2.fillPoly(a, [q], 0)
        if off: n, lab, st, _ = cv2.connectedComponentsWithStats(a); keep = 1 + int(np.argmax(st[1:, 4])); a[(lab != keep) & (st[lab][..., 4] < 400 * s * s)] = 0
        inner = cv2.erode(a, np.ones((3, 3), np.uint8)); pale = ((inner == 0) & (c.min(2) > 110)).astype(np.uint8) * 255
        c = cv2.inpaint(c, pale, 3, cv2.INPAINT_TELEA); a = cv2.GaussianBlur(inner, (0, 0), 0.7)
        x, y, w, h = cv2.boundingRect((a > 8).astype(np.uint8)); out = np.dstack([c, a])[y:y+h, x:x+w]
        if seat: ax, ay = seat[0]*s - x0 + 4 - x, seat[1]*s - y0 + 4 - y
        else: low = np.nonzero(out[int(h*.9):, :, 3].max(0) > 100)[0]; ax, ay = (low[0] + low[-1]) / 2, h - 4 * s * .6
        # sizes in the painting's pixels per sprite pixel are set in paintedRooms.ts from `unit`: sprite pixels per sheet pixel
        f = min(1, 1.1 / s) if s > 1.1 else 1; out = cv2.resize(out, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{O}/{room}-{k}.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 90]); meta[room]['people'][k] = [round(ax / w, 4), round(ay / h, 4), round(s * f, 4)]
json.dump(meta, open('src/world/paintedRooms.json', 'w'))
