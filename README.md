# The War of Freedom (웹 빌드)

*War the Knights*를 보고 새로 만든 3D 기사 팀 전투 게임 [The War of Freedom](https://github.com/chomginmoo/the_war_of_freedomu)을 브라우저에서 플레이할 수 있게 빌드하는 저장소입니다.

## 원본과 라이선스
- 게임 코드(`scenes/`, `scripts/`, `shaders/`, `tests/`)는 원본 저장소의 것을 그대로 가져왔습니다. 원본 README는 `docs/UPSTREAM_README.md`에 있습니다.
- 라이선스: Apache License 2.0 (`LICENSE`)

## 이 저장소에서 추가한 것
- `project.godot`: 원본에 없어서 새로 만든 Godot 프로젝트 설정입니다. 웹에서 돌아가는 Compatibility 렌더러를 쓰고, 조작키도 여기에 들어 있습니다.
- `export_presets.cfg`: 웹 내보내기 설정입니다. 스레드를 쓰지 않는 방식이라 특별한 서버 설정 없이 실행됩니다.
- `tools/build_web.sh`: 웹 빌드 스크립트입니다.

## 빌드
```bash
./tools/build_web.sh
```
- Godot 4.8과 웹 템플릿을 공식 배포처에서 내려받고, 공식 SHA-512 값으로 확인합니다. 처음 한 번만 약 1.4GB를 받습니다.
- 결과물은 `build/web/`에 생깁니다.
- 아티팩트 호스팅이 `.pck` 파일을 받지 않아서, 게임 데이터는 `index.pck.js`에 넣습니다.

## 조작키
| 입력 | 동작 |
| --- | --- |
| WASD / 마우스 | 이동 / 시점 |
| Shift / Space / Z | 달리기 / 점프 / 엎드리기 |
| P | 시점 전환 |
| 1 / 2 | 주무기만 / 보조 장비 사용 |
| Q / F / E / G | 단검 던지기 / 발차기 / 단검 줍기·뒤집기 / 든 물건 던지기 |
| 마우스 왼쪽 클릭 | 공격 |
