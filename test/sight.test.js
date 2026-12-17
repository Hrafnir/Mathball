import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector2, Vector3 } from 'three'
import { createMarker } from '../src/marker.js'

test('The raised sight stays centred and clear of the loader during movement and recoil', () => {
  const { scene, camera, update } = createMarker()
  const lens = scene.getObjectByName('Reflex lens')
  const ray = new Raycaster()
  const centre = new Vector3()
  for (const aspect of [4/3, 16/10, 16/9, 21/9]) {
    const state = { time: 1, speed: 1, sprint: true, aspect }
    update(.1, state)
    scene.updateMatrixWorld()
    assert.ok(lens.getWorldPosition(centre).project(camera).y < -.1)
    for (const recoil of [0, 1, .5]) {
      update(1/60, { ...state, aim: 1, recoil })
      scene.updateMatrixWorld()
      lens.getWorldPosition(centre).project(camera)
      assert.ok(Math.hypot(centre.x, centre.y) < 1e-6)
      for (const x of [-.18, 0, .18]) for (const y of [-.14, 0, .14]) {
        ray.setFromCamera(new Vector2(x / aspect, y), camera)
        const hits = ray.intersectObjects(scene.children)
        assert.ok(hits.some(hit => hit.object === lens))
        assert.ok(hits.every(hit => hit.object === lens), 'Sight window is obstructed')
      }
    }
  }
})
