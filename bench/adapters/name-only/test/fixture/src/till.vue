<script setup>
const props = defineProps({
  coins: Number,
  notes: {
    type: Array,
    required: true,
  },
})

const emit = defineEmits({
  counted: null,
  emptied(total) {
    return total >= 0
  },
})

const label = defineModel('label')
</script>

<script src="./elsewhere.js"></script>

<template>
  <input :value="label">
</template>
