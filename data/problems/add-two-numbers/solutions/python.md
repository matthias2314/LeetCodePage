```python
# Definition for singly-linked list.
# class ListNode(object):
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next
class Solution(object):
    def addTwoNumbers(self, l1, l2):
        def number(head):
            current = head
            number = 0
            power = 0
            while current is not None:
                number += current.val * (10**power)
                current = current.next
                power += 1
            return(number)

        Flist = []
        sum = number(l1) + number(l2)
        i = 0
        if sum == 0:
            Flist.append(0)
        else:
            while sum != 0:
                index = sum % 10
                sum = sum // 10
                Flist.append(index)
        

        dummy = ListNode(0)
        current = dummy 
        for index in Flist:
            current.next = ListNode(index)

            current = current.next

        return dummy.next
```
