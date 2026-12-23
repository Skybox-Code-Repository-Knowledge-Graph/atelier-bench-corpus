<template>
  <pre>
const outside = 1
  </pre>
  <button :class="kind" @click="unlock">{{ doubled }}</button>
</template>

<script lang="ts">
export const TILL = 'till'
</script>

<script
  setup
  lang="ts"
>
import { computed, ref } from 'vue'
import Drawer from './Drawer.vue'

// const hidden = 1
const props = withDefaults(defineProps<{
  amount: number
  readonly kind?: 'cash' | 'card'
}>(), {
  kind: 'cash',
})

const emit = defineEmits<{
  (e: 'paid', amount: number): void
  closed: [reason: string]
  'update:amount': [amount: number]
}>()

defineSlots<{
  footer(props: { amount: number }): any
}>()

const isOpen = ref(false)
const { inner, outer } = useDrawer()
const doubled = computed(() => props.amount * 2)

const unlock = () => {
  const local = doubled.value
  isOpen.value = local > 0
}

async function pay() {
  emit('paid', props.amount)
}

interface Receipt {
  printed: boolean
}

defineExpose({ unlock })
</script>

<style>
.till {
  color: red;
}
</style>
